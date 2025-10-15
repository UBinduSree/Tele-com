import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/utils/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, Search, Download, Upload, Package } from 'lucide-react';
import { toast } from 'sonner';

const Products = () => {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    description: '',
    stock_quantity: 0,
    reorder_point: 0,
    price: 0,
    supplier_id: '',
    supplier_name: ''
  });

  const canEdit = user?.role === 'admin' || user?.role === 'manager';

  useEffect(() => {
    fetchProducts();
    fetchSuppliers();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/products`);
      setProducts(response.data);
    } catch (error) {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const response = await axios.get(`${API}/suppliers`);
      setSuppliers(response.data);
    } catch (error) {
      console.error('Failed to load suppliers');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const selectedSupplier = suppliers.find(s => s.supplier_id === formData.supplier_id);
      const productData = {
        ...formData,
        supplier_name: selectedSupplier?.name || ''
      };

      if (editingProduct) {
        await axios.put(`${API}/products/${editingProduct.product_id}`, productData);
        toast.success('Product updated successfully');
      } else {
        await axios.post(`${API}/products`, productData);
        toast.success('Product created successfully');
      }
      fetchProducts();
      closeDialog();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Operation failed');
    }
  };

  const handleDelete = async (productId) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    try {
      await axios.delete(`${API}/products/${productId}`);
      toast.success('Product deleted');
      fetchProducts();
    } catch (error) {
      toast.error('Failed to delete product');
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData(product);
    setIsDialogOpen(true);
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingProduct(null);
    setFormData({
      name: '',
      category: '',
      description: '',
      stock_quantity: 0,
      reorder_point: 0,
      price: 0,
      supplier_id: '',
      supplier_name: ''
    });
  };

  const handleExport = async () => {
    try {
      const response = await axios.get(`${API}/products/export/csv`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'products.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Products exported successfully');
    } catch (error) {
      toast.error('Failed to export products');
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      await axios.post(`${API}/products/import/csv`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Products imported successfully');
      fetchProducts();
    } catch (error) {
      toast.error('Failed to import products');
    }
  };

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return <div className="flex justify-center items-center h-96"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600"></div></div>;
  }

  return (
    <div className="space-y-6" data-testid="products-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Products</h1>
          <p className="text-slate-600">Manage your inventory items</p>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <>
              <Button onClick={handleExport} variant="outline" className="gap-2" data-testid="export-button">
                <Download className="w-4 h-4" /> Export
              </Button>
              <label>
                <Button variant="outline" className="gap-2" as="span" data-testid="import-button">
                  <Upload className="w-4 h-4" /> Import
                </Button>
                <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
              </label>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-gradient-to-r from-cyan-500 to-teal-600 gap-2" onClick={closeDialog} data-testid="add-product-button">
                    <Plus className="w-4 h-4" /> Add Product
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{editingProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="name">Product Name *</Label>
                        <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required data-testid="product-name-input" />
                      </div>
                      <div>
                        <Label htmlFor="category">Category *</Label>
                        <Input id="category" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} required data-testid="product-category-input" />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Input id="description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} data-testid="product-description-input" />
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label htmlFor="stock_quantity">Stock Quantity *</Label>
                        <Input id="stock_quantity" type="number" value={formData.stock_quantity} onChange={(e) => setFormData({ ...formData, stock_quantity: parseInt(e.target.value) })} required data-testid="product-stock-input" />
                      </div>
                      <div>
                        <Label htmlFor="reorder_point">Reorder Point *</Label>
                        <Input id="reorder_point" type="number" value={formData.reorder_point} onChange={(e) => setFormData({ ...formData, reorder_point: parseInt(e.target.value) })} required data-testid="product-reorder-input" />
                      </div>
                      <div>
                        <Label htmlFor="price">Price *</Label>
                        <Input id="price" type="number" step="0.01" value={formData.price} onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })} required data-testid="product-price-input" />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="supplier_id">Supplier</Label>
                      <select id="supplier_id" value={formData.supplier_id} onChange={(e) => setFormData({ ...formData, supplier_id: e.target.value })} className="w-full h-10 px-3 rounded-md border border-slate-200 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500 focus:outline-none" data-testid="product-supplier-select">
                        <option value="">Select Supplier</option>
                        {suppliers.map(s => <option key={s.supplier_id} value={s.supplier_id}>{s.name}</option>)}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
                      <Button type="submit" className="bg-gradient-to-r from-cyan-500 to-teal-600" data-testid="submit-product-button">Submit</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <Input placeholder="Search products..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" data-testid="product-search-input" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map((product) => (
          <Card key={product.product_id} className="card-hover border-slate-200" data-testid="product-card">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <CardTitle className="text-lg">{product.name}</CardTitle>
                  <Badge variant="secondary" className="mt-2">{product.category}</Badge>
                </div>
                <div className="w-12 h-12 bg-gradient-to-br from-cyan-500 to-teal-600 rounded-lg flex items-center justify-center">
                  <Package className="w-6 h-6 text-white" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-slate-600">{product.description || 'No description'}</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <p className="text-slate-500">Stock</p>
                  <p className={`font-semibold ${product.stock_quantity <= product.reorder_point ? 'text-red-600' : 'text-slate-900'}`}>
                    {product.stock_quantity}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Price</p>
                  <p className="font-semibold text-slate-900">${product.price.toFixed(2)}</p>
                </div>
              </div>
              {product.supplier_name && (
                <p className="text-xs text-slate-500">Supplier: {product.supplier_name}</p>
              )}
              {canEdit && (
                <div className="flex gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={() => handleEdit(product)} className="flex-1" data-testid="edit-product-button">
                    <Edit className="w-4 h-4 mr-1" /> Edit
                  </Button>
                  {user?.role === 'admin' && (
                    <Button size="sm" variant="destructive" onClick={() => handleDelete(product.product_id)} data-testid="delete-product-button">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredProducts.length === 0 && (
        <Card className="p-12 text-center">
          <Package className="w-16 h-16 mx-auto mb-4 text-slate-300" />
          <p className="text-slate-500">No products found</p>
        </Card>
      )}
    </div>
  );
};

export default Products;
