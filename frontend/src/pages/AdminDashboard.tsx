import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import {
  Users,
  AlertTriangle,
  Activity,
  Shield,
  ChevronLeft,
  Search,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Send,
  BarChart3,
  FileText,
  Bell,
  UserCheck,
  TrendingUp,
  Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';

interface User {
  _id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastActive?: string;
}

interface Incident {
  _id: string;
  type: string;
  description?: string;
  severity: string;
  status: string;
  userId?: {
    _id: string;
    name: string;
    email: string;
  };
  location?: {
    coordinates: [number, number];
  };
  createdAt: string;
}

interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  totalIncidents: number;
  activeIncidents: number;
  resolvedIncidents: number;
  totalRoutes: number;
}

interface RecentActivity {
  _id: string;
  type: string;
  userId?: {
    name: string;
  };
  createdAt: string;
}

type ActiveTab = 'dashboard' | 'users' | 'incidents' | 'broadcast' | 'reports';

const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [incidentFilter, setIncidentFilter] = useState('');
  
  // Broadcast form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState('');
  
  const navigate = useNavigate();

  useEffect(() => {
    checkAdminAccess();
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'incidents') loadIncidents();
  }, [activeTab]);

  const checkAdminAccess = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await api.get('/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.role !== 'admin') {
        alert('Access denied. Admin privileges required.');
        navigate('/dashboard');
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      navigate('/login');
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await api.get('/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setStats(response.data.data.overview);
        setRecentActivity(response.data.data.recentActivity || []);
      }
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await api.get('/admin/users', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setUsers(response.data.data);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadIncidents = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const url = incidentFilter 
        ? `/admin/incidents?status=${incidentFilter}`
        : '/admin/incidents';
      
      const response = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setIncidents(response.data.data);
      }
    } catch (error) {
      console.error('Failed to load incidents:', error);
    } finally {
      setLoading(false);
    }
  };

  const deleteUser = async (userId: string) => {
    if (!window.confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await api.delete(`/admin/users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      alert('User deleted successfully');
      loadUsers();
    } catch (error: any) {
      console.error('Failed to delete user:', error);
      alert(error.response?.data?.message || 'Failed to delete user');
    }
  };

  const resolveIncident = async (incidentId: string) => {
    if (!window.confirm('Mark this incident as resolved?')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await api.put(`/admin/incidents/${incidentId}`, 
        { status: 'resolved' },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      alert('Incident resolved successfully');
      loadIncidents();
    } catch (error) {
      console.error('Failed to resolve incident:', error);
      alert('Failed to resolve incident');
    }
  };

  const deleteIncident = async (incidentId: string) => {
    if (!window.confirm('Are you sure you want to delete this incident?')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await api.delete(`/admin/incidents/${incidentId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      alert('Incident deleted successfully');
      loadIncidents();
    } catch (error) {
      console.error('Failed to delete incident:', error);
      alert('Failed to delete incident');
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!broadcastTitle || !broadcastMessage) {
      alert('Please fill in all fields');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await api.post('/admin/broadcast',
        {
          title: broadcastTitle,
          message: broadcastMessage,
          targetRole: broadcastTarget || undefined
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.data.success) {
        alert(response.data.message);
        setBroadcastTitle('');
        setBroadcastMessage('');
        setBroadcastTarget('');
      }
    } catch (error) {
      console.error('Failed to send broadcast:', error);
      alert('Failed to send broadcast');
    }
  };

  const filteredUsers = users.filter(user => {
    const searchLower = searchQuery.toLowerCase();
    const userName = user.username || user.firstName || user.lastName || '';
    const userEmail = user.email || '';
    
    return (
      userName.toLowerCase().includes(searchLower) ||
      userEmail.toLowerCase().includes(searchLower) ||
      (user.firstName && user.firstName.toLowerCase().includes(searchLower)) ||
      (user.lastName && user.lastName.toLowerCase().includes(searchLower))
    );
  });

  const getSeverityColor = (severity: string): string => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'low': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    
    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return date.toLocaleDateString();
  };

  if (loading && activeTab === 'dashboard') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Activity className="w-12 h-12 text-blue-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Link to="/dashboard">
              <button className="p-2 hover:bg-gray-100 rounded-lg">
                <ChevronLeft className="w-6 h-6 text-gray-600" />
              </button>
            </Link>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Admin Dashboard</h1>
              <p className="text-sm text-gray-500">System Management</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Shield className="w-6 h-6 text-blue-500" />
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white border-b border-gray-200 px-4">
        <div className="flex space-x-1 overflow-x-auto">
          {[
            { id: 'dashboard', label: 'Overview', icon: Activity },
            { id: 'users', label: 'Users', icon: Users },
            { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
            { id: 'broadcast', label: 'Broadcast', icon: Send },
            { id: 'reports', label: 'Reports', icon: FileText }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={`flex items-center space-x-2 px-4 py-3 border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span className="text-sm font-medium whitespace-nowrap">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-4 space-y-6">
        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                <Activity className="w-5 h-5 mr-2 text-blue-500" />
                System Overview
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-gray-900">
                    {stats?.totalUsers || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <Users className="w-3 h-3 mr-1" />
                    Total Users
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-green-600">
                    {stats?.activeUsers || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <UserCheck className="w-3 h-3 mr-1" />
                    Active Users
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-red-600">
                    {stats?.totalIncidents || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    Total Incidents
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-orange-600">
                    {stats?.activeIncidents || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <Bell className="w-3 h-3 mr-1" />
                    Active Incidents
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                <Clock className="w-5 h-5 mr-2 text-purple-500" />
                Recent Activity
              </h2>
              <div className="space-y-3">
                {recentActivity.length === 0 ? (
                  <div className="bg-white rounded-lg p-8 border border-gray-200 text-center">
                    <Activity className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-600 text-sm">No recent activity</p>
                  </div>
                ) : (
                  recentActivity.map(activity => (
                    <div key={activity._id} className="bg-white rounded-lg p-4 border border-gray-200">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-semibold text-sm">{activity.type}</h3>
                          <p className="text-xs text-gray-600 mt-1">
                            {activity.userId?.name || 'Anonymous User'}
                          </p>
                        </div>
                        <span className="text-xs text-gray-500">
                          {formatTimeAgo(activity.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <>
            <div className="flex items-center space-x-3 mb-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="space-y-3">
              {filteredUsers.length === 0 ? (
                <div className="bg-white rounded-lg p-8 border border-gray-200 text-center">
                  <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-600 text-sm">No users found</p>
                </div>
              ) : (
                filteredUsers.map(user => (
                  <div key={user._id} className="bg-white rounded-lg p-4 border border-gray-200">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900">
                          {user.firstName && user.lastName 
                            ? `${user.firstName} ${user.lastName}` 
                            : user.username || 'No name'}
                        </h3>
                        <p className="text-sm text-gray-600">{user.email}</p>
                        {user.username && (
                          <p className="text-xs text-gray-500 mt-1">@{user.username}</p>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          user.role === 'admin' 
                            ? 'bg-purple-100 text-purple-700' 
                            : 'bg-blue-100 text-blue-700'
                        }`}>
                          {user.role}
                        </span>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          user.isActive 
                            ? 'bg-green-100 text-green-700' 
                            : 'bg-gray-100 text-gray-700'
                        }`}>
                          {user.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">
                        Joined {new Date(user.createdAt).toLocaleDateString()}
                      </span>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => deleteUser(user._id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* Incidents Tab */}
        {activeTab === 'incidents' && (
          <>
            <div className="flex items-center space-x-3 mb-4">
              <select
                value={incidentFilter}
                onChange={(e) => {
                  setIncidentFilter(e.target.value);
                  loadIncidents();
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            <div className="space-y-3">
              {incidents.length === 0 ? (
                <div className="bg-white rounded-lg p-8 border border-gray-200 text-center">
                  <AlertTriangle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-600 text-sm">No incidents found</p>
                </div>
              ) : (
                incidents.map(incident => (
                  <div key={incident._id} className={`p-4 rounded-lg border ${getSeverityColor(incident.severity)}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center mb-1">
                          <AlertTriangle className="w-4 h-4 mr-2" />
                          <h3 className="font-semibold text-sm">{incident.type}</h3>
                        </div>
                        <p className="text-xs opacity-80 mb-1">
                          {incident.description || 'No description provided'}
                        </p>
                        <p className="text-xs opacity-70">
                          Reported by: {incident.userId?.name || 'Anonymous'}
                        </p>
                      </div>
                      <div className={`px-2 py-1 rounded text-xs font-medium ${
                        incident.severity === 'high' ? 'bg-red-500 text-white' :
                        incident.severity === 'medium' ? 'bg-orange-500 text-white' :
                        'bg-yellow-500 text-white'
                      }`}>
                        {incident.severity.toUpperCase()}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs opacity-70">
                        {formatTimeAgo(incident.createdAt)}
                      </span>
                      <div className="flex space-x-2">
                        {incident.status === 'active' && (
                          <button
                            onClick={() => resolveIncident(incident._id)}
                            className="flex items-center px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs"
                          >
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Resolve
                          </button>
                        )}
                        <button
                          onClick={() => deleteIncident(incident._id)}
                          className="flex items-center px-3 py-1 bg-red-500 hover:bg-red-600 text-white rounded-lg text-xs"
                        >
                          <Trash2 className="w-3 h-3 mr-1" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* Broadcast Tab */}
        {activeTab === 'broadcast' && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <Send className="w-5 h-5 mr-2 text-blue-500" />
              Send Broadcast Notification
            </h2>
            <div className="bg-white rounded-lg p-6 border border-gray-200">
              <form onSubmit={sendBroadcast} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Title
                  </label>
                  <input
                    type="text"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter notification title"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Message
                  </label>
                  <textarea
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    required
                    rows={4}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter notification message"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Target Audience
                  </label>
                  <select
                    value={broadcastTarget}
                    onChange={(e) => setBroadcastTarget(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Users</option>
                    <option value="user">Regular Users Only</option>
                    <option value="admin">Admins Only</option>
                  </select>
                </div>
                <Button type="submit" className="w-full bg-blue-500 hover:bg-blue-600">
                  <Send className="w-4 h-4 mr-2" />
                  Send Broadcast
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* Reports Tab */}
        {activeTab === 'reports' && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <FileText className="w-5 h-5 mr-2 text-purple-500" />
              Generate Reports
            </h2>
            <div className="bg-white rounded-lg p-6 border border-gray-200">
              <p className="text-gray-600 mb-4">
                Export data and generate comprehensive reports for analysis.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button className="bg-green-500 hover:bg-green-600">
                  <FileText className="w-4 h-4 mr-2" />
                  User Report
                </Button>
                <Button className="bg-orange-500 hover:bg-orange-600">
                  <BarChart3 className="w-4 h-4 mr-2" />
                  Incident Report
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Back to Main Dashboard */}
        <div className="mt-6">
          <Link to="/dashboard">
            <Button className="w-full bg-gray-500 hover:bg-gray-600">
              <ChevronLeft className="w-4 h-4 mr-2" />
              Back to Main Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;