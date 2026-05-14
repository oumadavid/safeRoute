import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import socketService from '../lib/socket';
import { getCurrentUserId } from '../lib/auth';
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
  Clock,
  Download,
  Filter,
  Eye,
  MapPin,
  Calendar,
  Settings,
  LogOut
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import L from 'leaflet';

const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6'];
const PENDING_INCIDENT_STATUSES = ['pending', 'pending_verification', 'pending_review'];
const ADMIN_HEATMAP_STATUS_QUERY = [
  ...PENDING_INCIDENT_STATUSES,
  'under_investigation',
  'verified',
  'approved',
  'hotspot_confirmed'
].join(',');

const isPendingIncidentStatus = (status: string) => PENDING_INCIDENT_STATUSES.includes(status);
const canConfirmIncidentAsHotspot = (status: string) =>
  ['under_investigation', 'verified', 'approved'].includes(status);

interface User {
  _id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  isActive: boolean;
  isPremium: boolean;
  createdAt: string;
  lastActive?: string;
  phone?: string;
}

interface Incident {
  _id: string;
  type: string;
  description?: string;
  severity: string;
  status: string;
  isHotspot?: boolean;
  userId?: {
    _id: string;
    username: string;
    email: string;
    firstName?: string;
    lastName?: string;
  };
  location?: {
    coordinates: [number, number];
  };
  createdAt: string;
  updatedAt?: string;
  adminNotes?: string;
  hotspotLabel?: string;
}

interface HeatmapIncident {
  _id: string;
  type: string;
  severity: string;
  status: string;
  isHotspot?: boolean;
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
  pendingIncidents?: number;
  verifiedIncidents?: number;
  hotspotIncidents?: number;
  rejectedIncidents?: number;
  totalRoutes: number;
}

interface RecentActivity {
  _id: string;
  type: string;
  userId?: {
    username: string;
    firstName?: string;
    lastName?: string;
  };
  createdAt: string;
}

interface TrendData {
  date: string;
  total: number;
}

type ActiveTab = 'dashboard' | 'users' | 'incidents' | 'broadcast' | 'reports' | 'analytics' | 'settings';

const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [heatmapIncidents, setHeatmapIncidents] = useState<HeatmapIncident[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [incidentFilter, setIncidentFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [trends, setTrends] = useState<TrendData[]>([]);
  const [usersPagination, setUsersPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [incidentsPagination, setIncidentsPagination] = useState({ page: 1, pages: 1, total: 0 });
  
  // Broadcast form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);

  // Report generation
  const [reportType, setReportType] = useState<'users' | 'incidents' | 'analytics'>('users');
  const [reportFormat, setReportFormat] = useState<'json' | 'csv'>('json');
  const [reportDateRange, setReportDateRange] = useState({ start: '', end: '' });
  const [generatingReport, setGeneratingReport] = useState(false);
  
  const navigate = useNavigate();

  useEffect(() => {
    checkAdminAccess();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const socket = socketService.connect(token, getCurrentUserId());
    socket.emit('join-admin-room');

    const handleAdminIncidentCreated = () => {
      loadDashboard();
      loadIncidents();
    };

    socket.on('admin-incident-created', handleAdminIncidentCreated);

    return () => {
      socket.off('admin-incident-created', handleAdminIncidentCreated);
      socketService.disconnect();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'incidents') loadIncidents();
    if (activeTab === 'analytics') loadAnalytics();
  }, [activeTab, incidentFilter, userFilter]);

  const checkAdminAccess = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/sys-admin-x9k2/login');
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
      navigate('/sys-admin-x9k2/login');
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const dashboardResponse = await api.get('/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (dashboardResponse.data.success) {
        setStats(dashboardResponse.data.data.overview);
        setRecentActivity(dashboardResponse.data.data.recentActivity || []);
      }

      try {
        const heatmapResponse = await api.get(`/admin/incidents/map?status=${ADMIN_HEATMAP_STATUS_QUERY}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (heatmapResponse.data.success) {
          setHeatmapIncidents(heatmapResponse.data.data || []);
        }
      } catch (heatmapError) {
        console.error('Failed to load heatmap data:', heatmapError);
        setHeatmapIncidents([]);
      }
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async (page = 1) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      let url = `/admin/users?page=${page}&limit=20`;
      if (searchQuery) url += `&search=${searchQuery}`;
      if (userFilter) url += `&role=${userFilter}`;

      const response = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setUsers(response.data.data);
        setUsersPagination(response.data.pagination);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadIncidents = async (page = 1) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      let url = `/admin/incidents?page=${page}&limit=20`;
      if (incidentFilter) url += `&status=${incidentFilter}`;

      const response = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setIncidents(response.data.data);
        setIncidentsPagination(response.data.pagination);
      }
    } catch (error) {
      console.error('Failed to load incidents:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await api.get('/analytics/trends?days=30', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setTrends(response.data.data);
      }
    } catch (error) {
      console.error('Failed to load analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewUser = async (userId: string) => {
    try {
      const token = localStorage.getItem('token');
      const response = await api.get(`/admin/users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setSelectedUser(response.data.data.user);
      }
    } catch (error) {
      console.error('Failed to load user:', error);
      alert('Failed to load user details');
    }
  };

  const updateUserRole = async (userId: string, newRole: 'user' | 'admin') => {
    if (!window.confirm(`Change user role to ${newRole}?`)) return;

    try {
      const token = localStorage.getItem('token');
      await api.put(`/admin/users/${userId}`, 
        { role: newRole },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      alert('User role updated successfully');
      loadUsers();
      setSelectedUser(null);
    } catch (error: any) {
      console.error('Failed to update user:', error);
      alert(error.response?.data?.message || 'Failed to update user');
    }
  };

  const toggleUserStatus = async (userId: string, currentStatus: boolean) => {
    if (!window.confirm(`${currentStatus ? 'Deactivate' : 'Activate'} this user?`)) return;

    try {
      const token = localStorage.getItem('token');
      await api.put(`/admin/users/${userId}`, 
        { isActive: !currentStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      alert(`User ${currentStatus ? 'deactivated' : 'activated'} successfully`);
      loadUsers();
    } catch (error) {
      console.error('Failed to toggle user status:', error);
      alert('Failed to update user status');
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
      setSelectedUser(null);
    } catch (error: any) {
      console.error('Failed to delete user:', error);
      alert(error.response?.data?.message || 'Failed to delete user');
    }
  };

  const updateIncidentReview = async (
    incidentId: string,
    payload: { status?: string; notes?: string; isHotspot?: boolean; hotspotLabel?: string },
    successMessage: string
  ) => {
    try {
      const token = localStorage.getItem('token');
      await api.put(`/admin/incidents/${incidentId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      alert(successMessage);
      loadIncidents();
      loadDashboard();
      setSelectedIncident(null);
    } catch (error) {
      console.error('Failed to update incident review:', error);
      alert('Failed to update incident');
    }
  };

  const markIncidentUnderInvestigation = async (incidentId: string) => {
    if (!window.confirm('Move this incident to under investigation?')) return;
    await updateIncidentReview(incidentId, { status: 'under_investigation' }, 'Incident moved to under investigation');
  };

  const approveIncident = async (incidentId: string) => {
    if (!window.confirm('Approve this incident for student visibility?')) return;
    await updateIncidentReview(incidentId, { status: 'verified' }, 'Incident approved successfully');
  };

  const rejectIncident = async (incidentId: string) => {
    if (!window.confirm('Reject this incident? It will remain hidden from students.')) return;
    await updateIncidentReview(incidentId, { status: 'rejected', isHotspot: false }, 'Incident rejected successfully');
  };

  const markIncidentAsHotspot = async (incidentId: string) => {
    if (!window.confirm('Confirm this place as a hotspot after investigation?')) return;
    await updateIncidentReview(incidentId, {
      status: 'hotspot_confirmed',
      isHotspot: true
    }, 'Hotspot confirmed successfully');
  };

  const resolveIncident = async (incidentId: string) => {
    if (!window.confirm('Mark this incident as resolved?')) {
      return;
    }

    await updateIncidentReview(incidentId, { status: 'resolved' }, 'Incident resolved successfully');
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
      setSelectedIncident(null);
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

    if (!window.confirm(`Send broadcast to ${broadcastTarget || 'all users'}?`)) {
      return;
    }

    setBroadcastSending(true);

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
    } catch (error: any) {
      console.error('Failed to send broadcast:', error);
      alert(error.response?.data?.message || 'Failed to send broadcast');
    } finally {
      setBroadcastSending(false);
    }
  };

  const generateReport = async () => {
    setGeneratingReport(true);

    try {
      const token = localStorage.getItem('token');
      let url = `/admin/reports/${reportType}`;
      
      if (reportDateRange.start && reportDateRange.end) {
        url += `?startDate=${reportDateRange.start}&endDate=${reportDateRange.end}`;
      }

      const response = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        const data = response.data.data;
        
        if (reportFormat === 'json') {
          downloadJSON(data, `${reportType}_report_${new Date().toISOString().split('T')[0]}.json`);
        } else {
          downloadCSV(data, `${reportType}_report_${new Date().toISOString().split('T')[0]}.csv`);
        }
        
        alert('Report generated successfully!');
      }
    } catch (error) {
      console.error('Failed to generate report:', error);
      alert('Failed to generate report');
    } finally {
      setGeneratingReport(false);
    }
  };

  const downloadJSON = (data: any, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadCSV = (data: any, filename: string) => {
    if (!Array.isArray(data) || data.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(','),
      ...data.map(row => 
        headers.map(header => {
          const value = row[header];
          return typeof value === 'string' && value.includes(',') 
            ? `"${value}"` 
            : value;
        }).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportUsersToCSV = () => {
    if (users.length === 0) {
      alert('No users to export');
      return;
    }

    const userData = users.map(user => ({
      Username: user.username,
      Email: user.email,
      'First Name': user.firstName || '',
      'Last Name': user.lastName || '',
      Role: user.role,
      'Is Active': user.isActive ? 'Yes' : 'No',
      'Is Premium': user.isPremium ? 'Yes' : 'No',
      'Created At': new Date(user.createdAt).toLocaleDateString()
    }));

    downloadCSV(userData, `users_export_${new Date().toISOString().split('T')[0]}.csv`);
  };

  const exportIncidentsToCSV = () => {
    if (incidents.length === 0) {
      alert('No incidents to export');
      return;
    }

    const incidentData = incidents.map(incident => ({
      Type: incident.type,
      Description: incident.description || '',
      Severity: incident.severity,
      Status: incident.status,
      'Reported By': incident.userId?.username || 'Anonymous',
      'Created At': new Date(incident.createdAt).toLocaleDateString()
    }));

    downloadCSV(incidentData, `incidents_export_${new Date().toISOString().split('T')[0]}.csv`);
  };

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to logout?')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      navigate('/sys-admin-x9k2/login');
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

  const getHeatColor = (incident: HeatmapIncident): string => {
    if (incident.isHotspot || incident.status === 'hotspot_confirmed') return '#dc2626';
    switch (incident.severity) {
      case 'critical':
        return '#991b1b';
      case 'high':
        return '#ef4444';
      case 'medium':
        return '#f97316';
      case 'low':
        return '#22c55e';
      default:
        return '#3b82f6';
    }
  };

  const getHeatRadius = (incident: HeatmapIncident): number => {
    switch (incident.severity) {
      case 'critical':
        return 18;
      case 'high':
        return 14;
      case 'medium':
        return 10;
      case 'low':
        return 8;
      default:
        return 8;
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

  const heatmapPoints = useMemo(() => {
    return heatmapIncidents
      .map((incident) => {
        const coords = incident.location?.coordinates;
        if (!coords || coords.length < 2) return null;
        const [lng, lat] = coords;
        return {
          ...incident,
          lat,
          lng
        };
      })
      .filter(Boolean) as Array<HeatmapIncident & { lat: number; lng: number }>;
  }, [heatmapIncidents]);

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
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button 
              onClick={() => navigate('/dashboard')}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <ChevronLeft className="w-6 h-6 text-gray-600" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Admin Dashboard</h1>
              <p className="text-sm text-gray-500">System Management</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Shield className="w-6 h-6 text-blue-500" />
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-gray-100 rounded-lg text-gray-600"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="px-4 py-4 pb-28 space-y-6">
        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                <MapPin className="w-5 h-5 mr-2 text-red-500" />
                Incident Review Heatmap
              </h2>
              <div className="relative bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="h-96 w-full">
                  <MapContainer
                    center={[-1.1016, 37.0144]}
                    zoom={15}
                    style={{ height: '100%', width: '100%' }}
                    zoomControl={true}
                  >
                    <TileLayer
                      attribution="&copy; OpenStreetMap contributors"
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {heatmapPoints.map((incident) => (
                      <CircleMarker
                        key={incident._id}
                        center={[incident.lat, incident.lng]}
                        radius={getHeatRadius(incident)}
                        pathOptions={{
                          color: getHeatColor(incident),
                          fillColor: getHeatColor(incident),
                          fillOpacity: incident.isHotspot || incident.status === 'hotspot_confirmed' ? 0.55 : 0.25,
                          weight: 1
                        }}
                      >
                        <Popup>
                          <div className="space-y-1">
                            <div className="font-semibold capitalize">{incident.type.replace(/_/g, ' ')}</div>
                            <div className="text-sm">Severity: {incident.severity}</div>
                            <div className="text-sm">Status: {incident.status}</div>
                            <div className="text-xs text-gray-500">
                              {new Date(incident.createdAt).toLocaleString()}
                            </div>
                          </div>
                        </Popup>
                      </CircleMarker>
                    ))}
                  </MapContainer>
                </div>
                <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur rounded-md border border-gray-200 px-3 py-2 text-xs shadow">
                  <div className="font-semibold text-gray-900 mb-1">Review legend</div>
                  <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500" /> Low</div>
                  <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500" /> Medium</div>
                  <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-500" /> High</div>
                  <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-700" /> Hotspot</div>
                </div>
                <div className="absolute top-3 left-3 bg-white/95 backdrop-blur rounded-md border border-gray-200 px-3 py-2 text-xs shadow">
                  {heatmapPoints.length} incident{heatmapPoints.length === 1 ? '' : 's'} in review
                </div>
              </div>
            </div>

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
                    {stats?.pendingIncidents ?? stats?.activeIncidents ?? 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <Bell className="w-3 h-3 mr-1" />
                    Pending Review
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-green-600">
                    {stats?.verifiedIncidents || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    Verified Incidents
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-red-600">
                    {stats?.hotspotIncidents || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <MapPin className="w-3 h-3 mr-1" />
                    Hotspots
                  </div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="text-2xl font-bold text-gray-700">
                    {stats?.rejectedIncidents || 0}
                  </div>
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <XCircle className="w-3 h-3 mr-1" />
                    Rejected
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
                            {activity.userId?.firstName || activity.userId?.username || 'Anonymous User'}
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

            {/* Quick Actions */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setActiveTab('broadcast')}
                  className="bg-blue-500 hover:bg-blue-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
                >
                  <Send className="w-5 h-5" />
                  <span className="font-medium">Send Broadcast</span>
                </button>
                <button
                  onClick={() => setActiveTab('reports')}
                  className="bg-green-500 hover:bg-green-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
                >
                  <Download className="w-5 h-5" />
                  <span className="font-medium">Export Report</span>
                </button>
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
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Roles</option>
                <option value="user">Users</option>
                <option value="admin">Admins</option>
              </select>
              <button
                onClick={exportUsersToCSV}
                className="px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg flex items-center space-x-1"
              >
                <Download className="w-4 h-4" />
                <span className="text-sm">CSV</span>
              </button>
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
                      <div className="flex items-center space-x-4 text-xs text-gray-500">
                        <span>Joined {new Date(user.createdAt).toLocaleDateString()}</span>
                        {user.isPremium && (
                          <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full font-medium">
                            Premium
                          </span>
                        )}
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => viewUser(user._id)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleUserStatus(user._id, user.isActive)}
                          className="p-2 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                          title={user.isActive ? 'Deactivate' : 'Activate'}
                        >
                          {user.isActive ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => deleteUser(user._id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete User"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pagination */}
            {usersPagination.pages > 1 && (
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-gray-600">
                  Page {usersPagination.page} of {usersPagination.pages}
                </p>
                <div className="flex space-x-2">
                  <button
                    onClick={() => loadUsers(usersPagination.page - 1)}
                    disabled={usersPagination.page === 1}
                    className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => loadUsers(usersPagination.page + 1)}
                    disabled={usersPagination.page === usersPagination.pages}
                    className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {/* User Detail Modal */}
            {selectedUser && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-lg p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold">User Details</h3>
                    <button onClick={() => setSelectedUser(null)} className="text-gray-500 hover:text-gray-700">
                      <XCircle className="w-6 h-6" />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-sm font-medium text-gray-600">Username</label>
                      <p className="text-gray-900">{selectedUser.username}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Email</label>
                      <p className="text-gray-900">{selectedUser.email}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Name</label>
                      <p className="text-gray-900">
                        {selectedUser.firstName && selectedUser.lastName 
                          ? `${selectedUser.firstName} ${selectedUser.lastName}` 
                          : 'Not provided'}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Phone</label>
                      <p className="text-gray-900">{selectedUser.phone || 'Not provided'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Role</label>
                      <div className="flex items-center space-x-2 mt-1">
                        <select
                          value={selectedUser.role}
                          onChange={(e) => updateUserRole(selectedUser._id, e.target.value as 'user' | 'admin')}
                          className="px-3 py-2 border border-gray-300 rounded-lg"
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Status</label>
                      <p className={`inline-block px-2 py-1 rounded-full text-sm ${
                        selectedUser.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {selectedUser.isActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Joined</label>
                      <p className="text-gray-900">{new Date(selectedUser.createdAt).toLocaleString()}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Last Active</label>
                      <p className="text-gray-900">
                        {selectedUser.lastActive ? new Date(selectedUser.lastActive).toLocaleString() : 'Never'}
                      </p>
                    </div>
                  </div>
                  <div className="flex space-x-2 mt-6">
                    <Button
                      onClick={() => toggleUserStatus(selectedUser._id, selectedUser.isActive)}
                      className="flex-1 bg-orange-500 hover:bg-orange-600"
                    >
                      {selectedUser.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button
                      onClick={() => deleteUser(selectedUser._id)}
                      className="flex-1 bg-red-500 hover:bg-red-600"
                    >
                      Delete User
                    </Button>
                  </div>
                </div>
              </div>
            )}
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
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Status</option>
                  <option value="pending">Pending</option>
                <option value="under_investigation">Under Investigation</option>
                <option value="verified">Verified</option>
                <option value="approved">Approved</option>
                <option value="hotspot_confirmed">Hotspot Confirmed</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </select>
              <button
                onClick={exportIncidentsToCSV}
                className="px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg flex items-center space-x-1"
              >
                <Download className="w-4 h-4" />
                <span className="text-sm">Export CSV</span>
              </button>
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
                        <div className="flex items-center space-x-3 text-xs opacity-70 mt-2">
                          <span>
                            Reported by: {incident.userId?.firstName || incident.userId?.username || 'Anonymous'}
                          </span>
                          {incident.location && (
                            <span className="flex items-center">
                              <MapPin className="w-3 h-3 mr-1" />
                              Location available
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className={`px-2 py-1 rounded text-xs font-medium ${
                          incident.severity === 'high' ? 'bg-red-500 text-white' :
                          incident.severity === 'medium' ? 'bg-orange-500 text-white' :
                          'bg-yellow-500 text-white'
                        }`}>
                          {incident.severity.toUpperCase()}
                        </div>
                        <div className={`px-2 py-1 rounded text-xs font-medium ${
                          isPendingIncidentStatus(incident.status) ? 'bg-yellow-100 text-yellow-700' :
                          incident.status === 'under_investigation' ? 'bg-orange-100 text-orange-700' :
                          incident.status === 'verified' || incident.status === 'approved' ? 'bg-green-100 text-green-700' :
                          incident.status === 'hotspot_confirmed' ? 'bg-red-100 text-red-700' :
                          incident.status === 'resolved' ? 'bg-green-100 text-green-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {incident.status}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs opacity-70">
                        {formatTimeAgo(incident.createdAt)}
                      </span>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => setSelectedIncident(incident)}
                          className="flex items-center px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs"
                        >
                          <Eye className="w-3 h-3 mr-1" />
                          View
                        </button>
                        {incident.status === 'active' && (
                          <button
                            onClick={() => resolveIncident(incident._id)}
                            className="flex items-center px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs"
                          >
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Resolve
                          </button>
                        )}
                        {isPendingIncidentStatus(incident.status) && (
                          <button
                            onClick={() => markIncidentUnderInvestigation(incident._id)}
                            className="flex items-center px-3 py-1 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg text-xs"
                          >
                            <Eye className="w-3 h-3 mr-1" />
                            Investigate
                          </button>
                        )}
                        {isPendingIncidentStatus(incident.status) && (
                          <button
                            onClick={() => approveIncident(incident._id)}
                            className="flex items-center px-3 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs"
                          >
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Approve
                          </button>
                        )}
                        {isPendingIncidentStatus(incident.status) && (
                          <button
                            onClick={() => rejectIncident(incident._id)}
                            className="flex items-center px-3 py-1 bg-gray-500 hover:bg-gray-600 text-white rounded-lg text-xs"
                          >
                            <XCircle className="w-3 h-3 mr-1" />
                            Reject
                          </button>
                        )}
                        {canConfirmIncidentAsHotspot(incident.status) ? (
                          <button
                            onClick={() => markIncidentAsHotspot(incident._id)}
                            className="flex items-center px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs"
                          >
                            <MapPin className="w-3 h-3 mr-1" />
                            Mark Hotspot
                          </button>
                        ) : null}
                        {incident.status === 'hotspot_confirmed' && (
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

            {/* Incident Detail Modal */}
            {selectedIncident && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-lg p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold">Incident Details</h3>
                    <button onClick={() => setSelectedIncident(null)} className="text-gray-500 hover:text-gray-700">
                      <XCircle className="w-6 h-6" />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-sm font-medium text-gray-600">Type</label>
                      <p className="text-gray-900 font-semibold">{selectedIncident.type}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Description</label>
                      <p className="text-gray-900">{selectedIncident.description || 'No description'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Severity</label>
                      <span className={`inline-block px-2 py-1 rounded text-sm font-medium ${
                        selectedIncident.severity === 'high' ? 'bg-red-100 text-red-700' :
                        selectedIncident.severity === 'medium' ? 'bg-orange-100 text-orange-700' :
                        'bg-yellow-100 text-yellow-700'
                      }`}>
                        {selectedIncident.severity}
                      </span>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Status</label>
                      <span className={`inline-block px-2 py-1 rounded text-sm font-medium ${
                         isPendingIncidentStatus(selectedIncident.status) ? 'bg-yellow-100 text-yellow-700' :
                        selectedIncident.status === 'under_investigation' ? 'bg-orange-100 text-orange-700' :
                        selectedIncident.status === 'verified' || selectedIncident.status === 'approved' ? 'bg-green-100 text-green-700' :
                        selectedIncident.status === 'hotspot_confirmed' ? 'bg-red-100 text-red-700' :
                        selectedIncident.status === 'resolved' ? 'bg-green-100 text-green-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {selectedIncident.status}
                      </span>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Hotspot</label>
                      <p className="text-gray-900">
                        {selectedIncident.isHotspot ? 'Yes' : 'No'}
                        {selectedIncident.hotspotLabel ? ` - ${selectedIncident.hotspotLabel}` : ''}
                      </p>
                    </div>
                    {selectedIncident.adminNotes && (
                      <div>
                        <label className="text-sm font-medium text-gray-600">Admin Notes</label>
                        <p className="text-gray-900">{selectedIncident.adminNotes}</p>
                      </div>
                    )}
                    <div>
                      <label className="text-sm font-medium text-gray-600">Reported By</label>
                      <p className="text-gray-900">
                        {selectedIncident.userId?.firstName || selectedIncident.userId?.username || 'Anonymous'}
                      </p>
                      {selectedIncident.userId?.email && (
                        <p className="text-sm text-gray-600">{selectedIncident.userId.email}</p>
                      )}
                    </div>
                    {selectedIncident.location && (
                      <div>
                        <label className="text-sm font-medium text-gray-600">Location</label>
                        <p className="text-gray-900 text-sm">
                          Lat: {selectedIncident.location.coordinates[1].toFixed(6)}, 
                          Lng: {selectedIncident.location.coordinates[0].toFixed(6)}
                        </p>
                      </div>
                    )}
                    <div>
                      <label className="text-sm font-medium text-gray-600">Reported</label>
                      <p className="text-gray-900">{formatTime(selectedIncident.createdAt)}</p>
                    </div>
                    {selectedIncident.updatedAt && (
                      <div>
                        <label className="text-sm font-medium text-gray-600">Last Updated</label>
                        <p className="text-gray-900">{formatTime(selectedIncident.updatedAt)}</p>
                      </div>
                    )}
                  </div>
                  <div className="flex space-x-2 mt-6">
                    {isPendingIncidentStatus(selectedIncident.status) && (
                      <Button
                        onClick={() => markIncidentUnderInvestigation(selectedIncident._id)}
                        className="flex-1 bg-yellow-500 hover:bg-yellow-600"
                      >
                        Investigate
                      </Button>
                    )}
                    {isPendingIncidentStatus(selectedIncident.status) && (
                      <Button
                        onClick={() => approveIncident(selectedIncident._id)}
                        className="flex-1 bg-green-600 hover:bg-green-700"
                      >
                        Approve
                      </Button>
                    )}
                    {isPendingIncidentStatus(selectedIncident.status) && (
                      <Button
                        onClick={() => rejectIncident(selectedIncident._id)}
                        className="flex-1 bg-gray-500 hover:bg-gray-600"
                      >
                        Reject
                      </Button>
                    )}
                    {canConfirmIncidentAsHotspot(selectedIncident.status) && (
                      <Button
                        onClick={() => markIncidentAsHotspot(selectedIncident._id)}
                        className="flex-1 bg-red-600 hover:bg-red-700"
                      >
                        Mark Hotspot
                      </Button>
                    )}
                    {selectedIncident.status === 'hotspot_confirmed' && (
                      <Button
                        onClick={() => resolveIncident(selectedIncident._id)}
                        className="flex-1 bg-green-500 hover:bg-green-600"
                      >
                        Mark Resolved
                      </Button>
                    )}
                    <Button
                      onClick={() => deleteIncident(selectedIncident._id)}
                      className="flex-1 bg-red-500 hover:bg-red-600"
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Analytics Tab */}
        {activeTab === 'analytics' && (
          <>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                <TrendingUp className="w-5 h-5 mr-2 text-blue-500" />
                Incident Trends (Last 30 Days)
              </h2>
              <div className="bg-white rounded-lg p-4 border border-gray-200">
                {trends.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <LineChart data={trends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={2} name="Incidents" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-center py-8">
                    <BarChart3 className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                    <p className="text-gray-600 text-sm">No analytics data available</p>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setActiveTab('reports')}
                className="bg-blue-500 hover:bg-blue-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
              >
                <FileText className="w-5 h-5" />
                <span className="font-medium">Generate Report</span>
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="bg-gray-500 hover:bg-gray-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
              >
                <Activity className="w-5 h-5" />
                <span className="font-medium">Overview</span>
              </button>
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
                    Title *
                  </label>
                  <input
                    type="text"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter notification title"
                    disabled={broadcastSending}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Message *
                  </label>
                  <textarea
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    required
                    rows={4}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter notification message"
                    disabled={broadcastSending}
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
                    disabled={broadcastSending}
                  >
                    <option value="">All Users</option>
                    <option value="user">Regular Users Only</option>
                    <option value="admin">Admins Only</option>
                  </select>
                </div>
                <Button 
                  type="submit" 
                  disabled={broadcastSending}
                  className="w-full bg-blue-500 hover:bg-blue-600"
                >
                  {broadcastSending ? (
                    <>
                      <Activity className="w-4 h-4 mr-2 animate-spin inline" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2 inline" />
                      Send Broadcast
                    </>
                  )}
                </Button>
              </form>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mt-4">
              <div className="flex items-start">
                <Bell className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5 mr-3" />
                <div>
                  <h3 className="font-medium text-yellow-900 mb-1">Broadcast Tips</h3>
                  <ul className="text-sm text-yellow-800 space-y-1">
                    <li>• Keep messages clear and concise</li>
                    <li>• Use appropriate targeting to avoid spam</li>
                    <li>• Test with admins first for important announcements</li>
                    <li>• Notifications are sent in real-time to active users</li>
                  </ul>
                </div>
              </div>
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
            
            <div className="bg-white rounded-lg p-6 border border-gray-200 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Report Type
                </label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as 'users' | 'incidents' | 'analytics')}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="users">Users Report</option>
                  <option value="incidents">Incidents Report</option>
                  <option value="analytics">Analytics Report</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Format
                </label>
                <select
                  value={reportFormat}
                  onChange={(e) => setReportFormat(e.target.value as 'json' | 'csv')}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="json">JSON</option>
                  <option value="csv">CSV</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Start Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={reportDateRange.start}
                    onChange={(e) => setReportDateRange(prev => ({ ...prev, start: e.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={reportDateRange.end}
                    onChange={(e) => setReportDateRange(prev => ({ ...prev, end: e.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <Button
                onClick={generateReport}
                disabled={generatingReport}
                className="w-full bg-green-500 hover:bg-green-600"
              >
                {generatingReport ? (
                  <>
                    <Activity className="w-4 h-4 mr-2 animate-spin inline" />
                    Generating Report...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-2 inline" />
                    Generate & Download Report
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                onClick={exportUsersToCSV}
                className="bg-blue-500 hover:bg-blue-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
              >
                <Download className="w-5 h-5" />
                <span className="font-medium">Quick Export Users</span>
              </button>
              <button
                onClick={exportIncidentsToCSV}
                className="bg-orange-500 hover:bg-orange-600 text-white p-4 rounded-lg flex items-center justify-center space-x-2"
              >
                <Download className="w-5 h-5" />
                <span className="font-medium">Quick Export Incidents</span>
              </button>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
              <div className="flex items-start">
                <FileText className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5 mr-3" />
                <div>
                  <h3 className="font-medium text-blue-900 mb-1">Report Information</h3>
                  <ul className="text-sm text-blue-800 space-y-1">
                    <li>• <strong>JSON:</strong> Structured data format, ideal for developers</li>
                    <li>• <strong>CSV:</strong> Spreadsheet format, easy to open in Excel</li>
                    <li>• Date range is optional - leave blank for all data</li>
                    <li>• Quick export buttons bypass date filtering</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <Settings className="w-5 h-5 mr-2 text-gray-500" />
              System Settings
            </h2>
            
            <div className="space-y-4">
              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">Admin Information</h3>
                <div className="space-y-2 text-sm">
                  <p className="text-gray-600">
                    <strong>Logged in as:</strong> {localStorage.getItem('user') ? 
                      JSON.parse(localStorage.getItem('user')!).email : 'Unknown'}
                  </p>
                  <p className="text-gray-600">
                    <strong>Role:</strong> Administrator
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">Quick Stats</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-600">Total Users</p>
                    <p className="text-2xl font-bold text-gray-900">{stats?.totalUsers || 0}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Total Incidents</p>
                    <p className="text-2xl font-bold text-gray-900">{stats?.totalIncidents || 0}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">Actions</h3>
                <div className="space-y-3">
                  <button
                    onClick={() => setActiveTab('dashboard')}
                    className="w-full p-3 text-left hover:bg-gray-50 rounded-lg border border-gray-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium">View Dashboard</span>
                                            <Activity className="w-4 h-4 text-gray-400" />
                    </div>
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full p-3 text-left hover:bg-gray-50 rounded-lg border border-gray-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-red-600">Logout</span>
                      <LogOut className="w-4 h-4 text-red-400" />
                    </div>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">System Information</h3>
                <div className="space-y-2 text-sm text-gray-600">
                  <p><strong>Version:</strong> 1.0.0</p>
                  <p><strong>Last Updated:</strong> {new Date().toLocaleDateString()}</p>
                  <p><strong>Environment:</strong> Production</p>
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-start">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5 mr-3" />
                  <div>
                    <h3 className="font-medium text-yellow-900 mb-1">Admin Guidelines</h3>
                    <ul className="text-sm text-yellow-800 space-y-1">
                      <li>• Always verify user actions before making changes</li>
                      <li>• Use broadcast notifications responsibly</li>
                      <li>• Regularly review incident reports</li>
                      <li>• Keep sensitive information secure</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto w-full max-w-7xl px-2 py-3 overflow-x-auto">
          <div className="mx-auto flex w-max items-center gap-2">
            {[
              { id: 'dashboard', label: 'Overview', icon: Activity },
              { id: 'users', label: 'Users', icon: Users },
              { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              { id: 'broadcast', label: 'Broadcast', icon: Send },
              { id: 'reports', label: 'Reports', icon: FileText },
              { id: 'settings', label: 'Settings', icon: Settings }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as ActiveTab)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
