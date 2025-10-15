from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, UploadFile, File
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import io
import csv
import pandas as pd

from auth import (
    verify_password, 
    get_password_hash, 
    create_access_token, 
    decode_access_token,
    Token
)


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")


# ===== MODELS =====

class UserBase(BaseModel):
    name: str
    email: EmailStr
    role: str

class UserCreate(UserBase):
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(UserBase):
    model_config = ConfigDict(extra="ignore")
    user_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ProductBase(BaseModel):
    name: str
    category: str
    description: Optional[str] = ""
    stock_quantity: int
    reorder_point: int
    price: float
    supplier_id: Optional[str] = None
    supplier_name: Optional[str] = None

class ProductCreate(ProductBase):
    pass

class ProductUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    stock_quantity: Optional[int] = None
    reorder_point: Optional[int] = None
    price: Optional[float] = None
    supplier_id: Optional[str] = None
    supplier_name: Optional[str] = None

class Product(ProductBase):
    model_config = ConfigDict(extra="ignore")
    product_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class SupplierBase(BaseModel):
    name: str
    contact_person: str
    phone: str
    email: EmailStr
    address: str

class SupplierCreate(SupplierBase):
    pass

class SupplierUpdate(BaseModel):
    name: Optional[str] = None
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    address: Optional[str] = None

class Supplier(SupplierBase):
    model_config = ConfigDict(extra="ignore")
    supplier_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class TransactionCreate(BaseModel):
    product_id: str
    quantity: int
    type: str
    notes: Optional[str] = ""

class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    transaction_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    product_id: str
    product_name: str
    quantity: int
    type: str
    user_id: str
    user_name: str
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    notes: Optional[str] = ""


class Alert(BaseModel):
    model_config = ConfigDict(extra="ignore")
    alert_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    message: str
    type: str
    product_id: str
    product_name: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    is_read: bool = False
    priority: str = "medium"


class DashboardStats(BaseModel):
    total_products: int
    low_stock_count: int
    total_suppliers: int
    total_transactions: int
    recent_transactions: List[Transaction]
    low_stock_products: List[Product]
    stock_by_category: dict


# ===== AUTHENTICATION =====

async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer":
            raise HTTPException(status_code=401, detail="Invalid authentication scheme")
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    
    token_data = decode_access_token(token)
    if token_data is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    user = await db.users.find_one({"user_id": token_data.user_id}, {"_id": 0})
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    
    return user


def require_role(allowed_roles: List[str]):
    async def role_checker(current_user: dict = Depends(get_current_user)):
        if current_user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return role_checker


async def check_and_create_alerts(product_id: str):
    product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if product and product["stock_quantity"] <= product["reorder_point"]:
        existing_alert = await db.alerts.find_one({
            "product_id": product_id,
            "is_read": False
        })
        
        if not existing_alert:
            alert = Alert(
                message=f"Low stock alert: {product['name']} is at {product['stock_quantity']} units (reorder point: {product['reorder_point']})",
                type="low_stock",
                product_id=product_id,
                product_name=product["name"],
                priority="high" if product["stock_quantity"] == 0 else "medium"
            )
            await db.alerts.insert_one(alert.model_dump())


# ===== AUTH ENDPOINTS =====

@api_router.post("/auth/signup", response_model=Token)
async def signup(user_data: UserCreate):
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user = User(
        name=user_data.name,
        email=user_data.email,
        role=user_data.role
    )
    user_dict = user.model_dump()
    user_dict["password_hash"] = get_password_hash(user_data.password)
    
    await db.users.insert_one(user_dict)
    
    access_token = create_access_token(
        data={"sub": user.user_id, "role": user.role}
    )
    
    return Token(
        access_token=access_token,
        token_type="bearer",
        user={
            "user_id": user.user_id,
            "name": user.name,
            "email": user.email,
            "role": user.role
        }
    )


@api_router.post("/auth/login", response_model=Token)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    access_token = create_access_token(
        data={"sub": user["user_id"], "role": user["role"]}
    )
    
    return Token(
        access_token=access_token,
        token_type="bearer",
        user={
            "user_id": user["user_id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"]
        }
    )


@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: dict = Depends(get_current_user)):
    return User(**current_user)


# ===== PRODUCT ENDPOINTS =====

@api_router.get("/products", response_model=List[Product])
async def get_products(
    search: Optional[str] = None,
    category: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    query = {}
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"category": {"$regex": search, "$options": "i"}}
        ]
    if category:
        query["category"] = category
    
    products = await db.products.find(query, {"_id": 0}).to_list(1000)
    return products


@api_router.get("/products/{product_id}", response_model=Product)
async def get_product(product_id: str, current_user: dict = Depends(get_current_user)):
    product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@api_router.post("/products", response_model=Product)
async def create_product(
    product_data: ProductCreate,
    current_user: dict = Depends(require_role(["admin", "manager"]))
):
    product = Product(**product_data.model_dump())
    await db.products.insert_one(product.model_dump())
    await check_and_create_alerts(product.product_id)
    return product


@api_router.put("/products/{product_id}", response_model=Product)
async def update_product(
    product_id: str,
    product_data: ProductUpdate,
    current_user: dict = Depends(require_role(["admin", "manager"]))
):
    existing_product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if not existing_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    update_data = {k: v for k, v in product_data.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.products.update_one(
        {"product_id": product_id},
        {"$set": update_data}
    )
    
    updated_product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    await check_and_create_alerts(product_id)
    return updated_product


@api_router.delete("/products/{product_id}")
async def delete_product(
    product_id: str,
    current_user: dict = Depends(require_role(["admin"]))
):
    result = await db.products.delete_one({"product_id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    await db.alerts.delete_many({"product_id": product_id})
    return {"message": "Product deleted successfully"}


# ===== SUPPLIER ENDPOINTS =====

@api_router.get("/suppliers", response_model=List[Supplier])
async def get_suppliers(current_user: dict = Depends(get_current_user)):
    suppliers = await db.suppliers.find({}, {"_id": 0}).to_list(1000)
    return suppliers


@api_router.post("/suppliers", response_model=Supplier)
async def create_supplier(
    supplier_data: SupplierCreate,
    current_user: dict = Depends(require_role(["admin", "manager"]))
):
    supplier = Supplier(**supplier_data.model_dump())
    await db.suppliers.insert_one(supplier.model_dump())
    return supplier


@api_router.put("/suppliers/{supplier_id}", response_model=Supplier)
async def update_supplier(
    supplier_id: str,
    supplier_data: SupplierUpdate,
    current_user: dict = Depends(require_role(["admin", "manager"]))
):
    existing_supplier = await db.suppliers.find_one({"supplier_id": supplier_id}, {"_id": 0})
    if not existing_supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    
    update_data = {k: v for k, v in supplier_data.model_dump().items() if v is not None}
    await db.suppliers.update_one(
        {"supplier_id": supplier_id},
        {"$set": update_data}
    )
    
    updated_supplier = await db.suppliers.find_one({"supplier_id": supplier_id}, {"_id": 0})
    return updated_supplier


@api_router.delete("/suppliers/{supplier_id}")
async def delete_supplier(
    supplier_id: str,
    current_user: dict = Depends(require_role(["admin"]))
):
    result = await db.suppliers.delete_one({"supplier_id": supplier_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return {"message": "Supplier deleted successfully"}


# ===== TRANSACTION ENDPOINTS =====

@api_router.get("/transactions", response_model=List[Transaction])
async def get_transactions(
    limit: int = 100,
    current_user: dict = Depends(get_current_user)
):
    transactions = await db.transactions.find({}, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(limit)
    return transactions


@api_router.post("/transactions", response_model=Transaction)
async def create_transaction(
    transaction_data: TransactionCreate,
    current_user: dict = Depends(get_current_user)
):
    product = await db.products.find_one({"product_id": transaction_data.product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    if transaction_data.type == "IN":
        new_quantity = product["stock_quantity"] + transaction_data.quantity
    elif transaction_data.type == "OUT":
        new_quantity = product["stock_quantity"] - transaction_data.quantity
        if new_quantity < 0:
            raise HTTPException(status_code=400, detail="Insufficient stock")
    else:
        raise HTTPException(status_code=400, detail="Invalid transaction type")
    
    await db.products.update_one(
        {"product_id": transaction_data.product_id},
        {"$set": {"stock_quantity": new_quantity, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    transaction = Transaction(
        product_id=transaction_data.product_id,
        product_name=product["name"],
        quantity=transaction_data.quantity,
        type=transaction_data.type,
        user_id=current_user["user_id"],
        user_name=current_user["name"],
        notes=transaction_data.notes
    )
    await db.transactions.insert_one(transaction.model_dump())
    await check_and_create_alerts(transaction_data.product_id)
    return transaction


# ===== ALERT ENDPOINTS =====

@api_router.get("/alerts", response_model=List[Alert])
async def get_alerts(
    unread_only: bool = False,
    current_user: dict = Depends(get_current_user)
):
    query = {"is_read": False} if unread_only else {}
    alerts = await db.alerts.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return alerts


@api_router.put("/alerts/{alert_id}/read")
async def mark_alert_read(
    alert_id: str,
    current_user: dict = Depends(get_current_user)
):
    result = await db.alerts.update_one(
        {"alert_id": alert_id},
        {"$set": {"is_read": True}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"message": "Alert marked as read"}


@api_router.delete("/alerts/{alert_id}")
async def delete_alert(
    alert_id: str,
    current_user: dict = Depends(get_current_user)
):
    result = await db.alerts.delete_one({"alert_id": alert_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"message": "Alert deleted"}


# ===== USER MANAGEMENT =====

@api_router.get("/users", response_model=List[User])
async def get_users(current_user: dict = Depends(require_role(["admin"]))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users


@api_router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    current_user: dict = Depends(require_role(["admin"]))
):
    if user_id == current_user["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    
    result = await db.users.delete_one({"user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted successfully"}


# ===== DASHBOARD =====

@api_router.get("/dashboard/stats", response_model=DashboardStats)
async def get_dashboard_stats(current_user: dict = Depends(get_current_user)):
    total_products = await db.products.count_documents({})
    total_suppliers = await db.suppliers.count_documents({})
    total_transactions = await db.transactions.count_documents({})
    
    low_stock_products = await db.products.find(
        {"$expr": {"$lte": ["$stock_quantity", "$reorder_point"]}},
        {"_id": 0}
    ).to_list(100)
    
    low_stock_count = len(low_stock_products)
    
    recent_transactions = await db.transactions.find(
        {},
        {"_id": 0}
    ).sort("timestamp", -1).limit(10).to_list(10)
    
    pipeline = [
        {
            "$group": {
                "_id": "$category",
                "total_stock": {"$sum": "$stock_quantity"},
                "product_count": {"$sum": 1}
            }
        }
    ]
    category_stats = await db.products.aggregate(pipeline).to_list(100)
    stock_by_category = {
        item["_id"]: {
            "total_stock": item["total_stock"],
            "product_count": item["product_count"]
        }
        for item in category_stats
    }
    
    return DashboardStats(
        total_products=total_products,
        low_stock_count=low_stock_count,
        total_suppliers=total_suppliers,
        total_transactions=total_transactions,
        recent_transactions=recent_transactions,
        low_stock_products=low_stock_products,
        stock_by_category=stock_by_category
    )


# ===== CSV IMPORT/EXPORT =====

@api_router.get("/products/export/csv")
async def export_products_csv(current_user: dict = Depends(get_current_user)):
    products = await db.products.find({}, {"_id": 0}).to_list(1000)
    
    if not products:
        raise HTTPException(status_code=404, detail="No products to export")
    
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=products[0].keys())
    writer.writeheader()
    writer.writerows(products)
    
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=products.csv"}
    )


@api_router.post("/products/import/csv")
async def import_products_csv(
    file: UploadFile = File(...),
    current_user: dict = Depends(require_role(["admin", "manager"]))
):
    try:
        contents = await file.read()
        df = pd.read_csv(io.StringIO(contents.decode('utf-8')))
        
        imported_count = 0
        errors = []
        
        for index, row in df.iterrows():
            try:
                product = Product(
                    name=row.get('name', ''),
                    category=row.get('category', ''),
                    description=row.get('description', ''),
                    stock_quantity=int(row.get('stock_quantity', 0)),
                    reorder_point=int(row.get('reorder_point', 0)),
                    price=float(row.get('price', 0.0)),
                    supplier_id=row.get('supplier_id', None),
                    supplier_name=row.get('supplier_name', None)
                )
                await db.products.insert_one(product.model_dump())
                imported_count += 1
                await check_and_create_alerts(product.product_id)
            except Exception as e:
                errors.append(f"Row {index + 1}: {str(e)}")
        
        return {
            "message": f"Successfully imported {imported_count} products",
            "imported_count": imported_count,
            "errors": errors if errors else None
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing CSV: {str(e)}")


# ===== SEED DATA =====

@api_router.post("/seed/data")
async def seed_data():
    existing_products = await db.products.count_documents({})
    if existing_products > 0:
        return {"message": "Database already contains data"}
    
    # Create users
    admin = User(name="Admin User", email="admin@tims.com", role="admin")
    admin_dict = admin.model_dump()
    admin_dict["password_hash"] = get_password_hash("admin123")
    await db.users.insert_one(admin_dict)
    
    manager = User(name="Manager User", email="manager@tims.com", role="manager")
    manager_dict = manager.model_dump()
    manager_dict["password_hash"] = get_password_hash("manager123")
    await db.users.insert_one(manager_dict)
    
    staff = User(name="Staff User", email="staff@tims.com", role="staff")
    staff_dict = staff.model_dump()
    staff_dict["password_hash"] = get_password_hash("staff123")
    await db.users.insert_one(staff_dict)
    
    # Create suppliers
    suppliers = [
        Supplier(name="Cisco Networks", contact_person="John Smith", phone="+1-555-0101",
                 email="sales@cisco.com", address="170 West Tasman Drive, San Jose, CA 95134, USA"),
        Supplier(name="Huawei Technologies", contact_person="Li Wei", phone="+86-755-28780808",
                 email="support@huawei.com", address="Huawei Base, Bantian, Longgang District, Shenzhen, China"),
        Supplier(name="Nokia Networks", contact_person="Anna Korhonen", phone="+358-9-1991",
                 email="info@nokia.com", address="Karaportti 3, 02610 Espoo, Finland"),
        Supplier(name="Ericsson AB", contact_person="Erik Svensson", phone="+46-10-719-0000",
                 email="contact@ericsson.com", address="Torshamnsgatan 23, 164 83 Stockholm, Sweden")
    ]
    
    for supplier in suppliers:
        await db.suppliers.insert_one(supplier.model_dump())
    
    # Create products
    products = [
        Product(name="Cisco Catalyst 9300 Switch", category="Network Switches",
                description="48-port enterprise-grade network switch with PoE+",
                stock_quantity=25, reorder_point=10, price=8500.00,
                supplier_id=suppliers[0].supplier_id, supplier_name=suppliers[0].name),
        Product(name="Huawei OptiXstar Router", category="Routers",
                description="High-performance core router for telecom networks",
                stock_quantity=5, reorder_point=8, price=15000.00,
                supplier_id=suppliers[1].supplier_id, supplier_name=suppliers[1].name),
        Product(name="Nokia AirScale Base Station", category="Base Stations",
                description="5G-ready base station for cellular networks",
                stock_quantity=12, reorder_point=5, price=45000.00,
                supplier_id=suppliers[2].supplier_id, supplier_name=suppliers[2].name),
        Product(name="Ericsson Radio 4449", category="Radio Equipment",
                description="Multi-band radio unit for 5G networks",
                stock_quantity=18, reorder_point=10, price=28000.00,
                supplier_id=suppliers[3].supplier_id, supplier_name=suppliers[3].name),
        Product(name="Cat6 Ethernet Cable (1000ft)", category="Cables",
                description="Bulk Cat6 networking cable for installations",
                stock_quantity=150, reorder_point=50, price=250.00,
                supplier_id=suppliers[0].supplier_id, supplier_name=suppliers[0].name),
        Product(name="Fiber Optic Cable (Single-Mode)", category="Cables",
                description="High-speed fiber optic cable for long-distance transmission",
                stock_quantity=200, reorder_point=100, price=3.50,
                supplier_id=suppliers[1].supplier_id, supplier_name=suppliers[1].name),
        Product(name="SIM Cards (Bulk 1000)", category="SIM Cards",
                description="Programmable SIM cards for mobile networks",
                stock_quantity=5000, reorder_point=2000, price=0.50,
                supplier_id=suppliers[2].supplier_id, supplier_name=suppliers[2].name),
        Product(name="eSIM Modules", category="SIM Cards",
                description="Embedded SIM modules for IoT devices",
                stock_quantity=3000, reorder_point=1500, price=1.20,
                supplier_id=suppliers[2].supplier_id, supplier_name=suppliers[2].name),
        Product(name="WiFi 6 Access Points", category="Wireless Equipment",
                description="Enterprise WiFi 6 access points with dual-band support",
                stock_quantity=40, reorder_point=20, price=450.00,
                supplier_id=suppliers[0].supplier_id, supplier_name=suppliers[0].name),
        Product(name="Optical Network Terminal (ONT)", category="Modems",
                description="Fiber-to-the-home ONT device for broadband access",
                stock_quantity=8, reorder_point=15, price=120.00,
                supplier_id=suppliers[1].supplier_id, supplier_name=suppliers[1].name),
        Product(name="DOCSIS 3.1 Cable Modem", category="Modems",
                description="High-speed cable modem for broadband internet",
                stock_quantity=60, reorder_point=30, price=180.00,
                supplier_id=suppliers[0].supplier_id, supplier_name=suppliers[0].name),
        Product(name="Antenna Array (Massive MIMO)", category="Antennas",
                description="64T64R massive MIMO antenna for 5G networks",
                stock_quantity=7, reorder_point=12, price=35000.00,
                supplier_id=suppliers[3].supplier_id, supplier_name=suppliers[3].name)
    ]
    
    for product in products:
        await db.products.insert_one(product.model_dump())
        await check_and_create_alerts(product.product_id)
    
    return {
        "message": "Sample data seeded successfully",
        "users_created": 3,
        "suppliers_created": len(suppliers),
        "products_created": len(products),
        "credentials": {
            "admin": {"email": "admin@tims.com", "password": "admin123"},
            "manager": {"email": "manager@tims.com", "password": "manager123"},
            "staff": {"email": "staff@tims.com", "password": "staff123"}
        }
    }


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
