import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/utils/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Users as UsersIcon, Trash2, Shield, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Navigate } from 'react-router-dom';

const Users = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchUsers();
    }
  }, [user]);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/users`);
      setUsers(response.data);
    } catch (error) {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (userId) => {
    if (!window.confirm('Are you sure you want to delete this user?')) return;
    try {
      await axios.delete(`${API}/users/${userId}`);
      toast.success('User deleted successfully');
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to delete user');
    }
  };

  if (user?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  if (loading) {
    return <div className="flex justify-center items-center h-96"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600"></div></div>;
  }

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-700';
      case 'manager': return 'bg-blue-100 text-blue-700';
      case 'staff': return 'bg-green-100 text-green-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'admin': return Shield;
      case 'manager': return UsersIcon;
      default: return UserIcon;
    }
  };

  return (
    <div className="space-y-6" data-testid="users-page">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">User Management</h1>
        <p className="text-slate-600">Manage system users and roles</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {users.map((u) => {
          const RoleIcon = getRoleIcon(u.role);
          return (
            <Card key={u.user_id} className="card-hover border-slate-200" data-testid="user-card">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{u.name}</CardTitle>
                    <p className="text-sm text-slate-500 mt-1">{u.email}</p>
                  </div>
                  <div className="w-12 h-12 bg-gradient-to-br from-cyan-500 to-teal-600 rounded-lg flex items-center justify-center">
                    <RoleIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <Badge className={`${getRoleBadgeColor(u.role)} capitalize`}>
                    {u.role}
                  </Badge>
                  <p className="text-xs text-slate-500">
                    Joined: {new Date(u.created_at).toLocaleDateString()}
                  </p>
                  {u.user_id !== user.user_id && (
                    <Button size="sm" variant="destructive" onClick={() => handleDelete(u.user_id)} className="w-full" data-testid="delete-user-button">
                      <Trash2 className="w-4 h-4 mr-1" /> Delete User
                    </Button>
                  )}
                  {u.user_id === user.user_id && (
                    <Badge variant="outline" className="w-full justify-center">Current User</Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {users.length === 0 && (
        <Card className="p-12 text-center">
          <UsersIcon className="w-16 h-16 mx-auto mb-4 text-slate-300" />
          <p className="text-slate-500">No users found</p>
        </Card>
      )}

      <Card className="border-slate-200 bg-cyan-50">
        <CardContent className="p-6">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-cyan-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-cyan-900 mb-1">Role Permissions</h4>
              <ul className="text-sm text-cyan-800 space-y-1">
                <li><strong>Admin:</strong> Full access including user management</li>
                <li><strong>Manager:</strong> Manage products, suppliers, and transactions</li>
                <li><strong>Staff:</strong> View products and perform transactions</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Users;
