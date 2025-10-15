import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/utils/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, ArrowDownCircle, ArrowUpCircle, ArrowLeftRight } from 'lucide-react';
import { toast } from 'sonner';

const Transactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    product_id: '',
    quantity: 1,
    type: 'IN',
    notes: ''
  });

  useEffect(() => {
    fetchTransactions();
    fetchProducts();
  }, []);

  const fetchTransactions = async () => {
    try {
      const response = await axios.get(`${API}/transactions`);
      setTransactions(response.data);
    } catch (error) {
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/products`);
      setProducts(response.data);
    } catch (error) {
      console.error('Failed to load products');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/transactions`, formData);
      toast.success('Transaction recorded successfully');
      fetchTransactions();
      fetchProducts();
      closeDialog();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Transaction failed');
    }
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setFormData({
      product_id: '',
      quantity: 1,
      type: 'IN',
      notes: ''
    });
  };

  if (loading) {
    return <div className="flex justify-center items-center h-96"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600"></div></div>;
  }

  return (
    <div className="space-y-6" data-testid="transactions-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Transactions</h1>
          <p className="text-slate-600">Track stock movements</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-to-r from-cyan-500 to-teal-600 gap-2" onClick={closeDialog} data-testid="add-transaction-button">
              <Plus className="w-4 h-4" /> New Transaction
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Record Stock Transaction</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="product_id">Product *</Label>
                <select id="product_id" value={formData.product_id} onChange={(e) => setFormData({ ...formData, product_id: e.target.value })} className="w-full h-10 px-3 rounded-md border border-slate-200 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500 focus:outline-none" required data-testid="transaction-product-select">
                  <option value="">Select Product</option>
                  {products.map(p => <option key={p.product_id} value={p.product_id}>{p.name} (Stock: {p.stock_quantity})</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="type">Transaction Type *</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setFormData({ ...formData, type: 'IN' })} className={`h-12 rounded-lg border-2 font-medium flex items-center justify-center gap-2 ${formData.type === 'IN' ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-200 text-slate-600'}`} data-testid="type-in-button">
                    <ArrowDownCircle className="w-5 h-5" /> Stock IN
                  </button>
                  <button type="button" onClick={() => setFormData({ ...formData, type: 'OUT' })} className={`h-12 rounded-lg border-2 font-medium flex items-center justify-center gap-2 ${formData.type === 'OUT' ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600'}`} data-testid="type-out-button">
                    <ArrowUpCircle className="w-5 h-5" /> Stock OUT
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="quantity">Quantity *</Label>
                <Input id="quantity" type="number" min="1" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) })} required data-testid="transaction-quantity-input" />
              </div>
              <div>
                <Label htmlFor="notes">Notes</Label>
                <Input id="notes" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Optional notes..." data-testid="transaction-notes-input" />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
                <Button type="submit" className="bg-gradient-to-r from-cyan-500 to-teal-600" data-testid="submit-transaction-button">Record</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>Transaction History</CardTitle>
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
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Notes</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.transaction_id} className="border-b border-slate-100 hover:bg-slate-50" data-testid="transaction-row">
                    <td className="py-3 px-4 text-sm text-slate-900">{transaction.product_name}</td>
                    <td className="py-3 px-4">
                      <Badge variant={transaction.type === 'IN' ? 'success' : 'secondary'} className={transaction.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}>
                        {transaction.type === 'IN' ? <ArrowDownCircle className="w-3 h-3 mr-1" /> : <ArrowUpCircle className="w-3 h-3 mr-1" />}
                        {transaction.type}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-sm text-right font-medium text-slate-900">{transaction.quantity}</td>
                    <td className="py-3 px-4 text-sm text-slate-600">{transaction.user_name}</td>
                    <td className="py-3 px-4 text-sm text-slate-600">{new Date(transaction.timestamp).toLocaleString()}</td>
                    <td className="py-3 px-4 text-sm text-slate-600">{transaction.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {transactions.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <ArrowLeftRight className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                <p>No transactions recorded yet</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Transactions;
