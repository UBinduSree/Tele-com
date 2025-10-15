import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/utils/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Package, TrendingDown, Truck, ArrowLeftRight, AlertTriangle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { toast } from 'sonner';

const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const response = await axios.get(`${API}/dashboard/stats`);
      setStats(response.data);
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600"></div>
      </div>
    );
  }

  const statCards = [
    {
      title: 'Total Products',
      value: stats?.total_products || 0,
      icon: Package,
      bgColor: 'from-cyan-500 to-teal-600',
      testId: 'total-products-stat'
    },
    {
      title: 'Low Stock Items',
      value: stats?.low_stock_count || 0,
      icon: TrendingDown,
      bgColor: 'from-orange-500 to-red-600',
      testId: 'low-stock-stat'
    },
    {
      title: 'Total Suppliers',
      value: stats?.total_suppliers || 0,
      icon: Truck,
      bgColor: 'from-violet-500 to-purple-600',
      testId: 'total-suppliers-stat'
    },
    {
      title: 'Transactions',
      value: stats?.total_transactions || 0,
      icon: ArrowLeftRight,
      bgColor: 'from-emerald-500 to-green-600',
      testId: 'total-transactions-stat'
    }
  ];

  // Prepare category chart data
  const categoryData = Object.entries(stats?.stock_by_category || {}).map(([category, data]) => ({
    name: category,
    stock: data.total_stock,
    products: data.product_count
  }));

  const COLORS = ['#06b6d4', '#14b8a6', '#8b5cf6', '#f59e0b', '#ef4444', '#10b981'];

  return (
    <div className="space-y-8 animate-fadeIn" data-testid="dashboard-page">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">Dashboard Overview</h1>
        <p className="text-slate-600">Real-time inventory metrics and analytics</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((card, index) => (
          <Card key={index} className="card-hover border-slate-200 overflow-hidden" data-testid={card.testId}>
            <CardContent className="p-0">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-12 h-12 rounded-lg bg-gradient-to-br ${card.bgColor} flex items-center justify-center shadow-lg`}>
                    <card.icon className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-slate-900">{card.value}</p>
                  </div>
                </div>
                <p className="text-sm font-medium text-slate-600">{card.title}</p>
              </div>
              <div className={`h-1 bg-gradient-to-r ${card.bgColor}`}></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stock by Category Chart */}
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle className="text-slate-900">Stock by Category</CardTitle>
            <CardDescription>Total units per product category</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis 
                  dataKey="name" 
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'white', 
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }}
                />
                <Bar dataKey="stock" fill="#06b6d4" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Low Stock Alerts */}
        <Card className="border-slate-200">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-slate-900">Low Stock Alerts</CardTitle>
                <CardDescription>Products below reorder point</CardDescription>
              </div>
              <Badge variant="destructive" className="bg-red-500">
                {stats?.low_stock_products?.length || 0}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {stats?.low_stock_products?.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Package className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p>All products are well stocked!</p>
                </div>
              ) : (
                stats?.low_stock_products?.map((product) => (
                  <div
                    key={product.product_id}
                    className="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                      <div>
                        <p className="font-medium text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-600">{product.category}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-red-600">{product.stock_quantity}</p>
                      <p className="text-xs text-slate-500">Reorder: {product.reorder_point}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-slate-900">Recent Transactions</CardTitle>
          <CardDescription>Latest stock movements</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Product</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Type</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Quantity</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">User</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Date</th>
                </tr>
              </thead>
              <tbody>
                {stats?.recent_transactions?.map((transaction) => (
                  <tr key={transaction.transaction_id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 text-sm text-slate-900">{transaction.product_name}</td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={transaction.type === 'IN' ? 'success' : 'secondary'}
                        className={transaction.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}
                      >
                        {transaction.type}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-sm text-right font-medium text-slate-900">
                      {transaction.quantity}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600">{transaction.user_name}</td>
                    <td className="py-3 px-4 text-sm text-slate-600">
                      {new Date(transaction.timestamp).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
