import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import {
  TrendingUp,
  MapPin,
  AlertTriangle,
  Clock,
  Shield,
  Activity,
  ChevronLeft,
  Target,
  Lightbulb
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6'];

interface TrendData {
  date: string;
  total: number;
  [key: string]: any;
}

interface Hotspot {
  location: {
    lat: number;
    lng: number;
  };
  incidentCount: number;
  riskLevel: 'high' | 'medium' | 'low';
  incidents: Array<{ type: string; severity: string }>;
}

interface Stats {
  overview: {
    total: number;
    active: number;
    resolved: number;
  };
  bySeverity: Array<{ _id: string; count: number }>;
  byType: Array<{ _id: string; count: number }>;
}

interface Insight {
  type: string;
  title: string;
  message: string;
  severity: 'high' | 'medium' | 'low';
  actionable: boolean;
}

const Analytics: React.FC = () => {
  const [timeRange, setTimeRange] = useState<number>(30);
  const [trends, setTrends] = useState<TrendData[]>([]);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      if (!token) {
        console.error('No token found');
        return;
      }

      const headers = { Authorization: `Bearer ${token}` };

      // Fetch all analytics data
      const [trendsRes, hotspotsRes, statsRes, insightsRes] = await Promise.all([
        api.get(`/analytics/trends?days=${timeRange}`, { headers }),
        api.get(`/analytics/hotspots?days=${timeRange}`, { headers }),
        api.get(`/analytics/stats?days=${timeRange}`, { headers }),
        api.get(`/analytics/insights`, { headers })
      ]);

      if (trendsRes.data.success) setTrends(trendsRes.data.data);
      if (hotspotsRes.data.success) setHotspots(hotspotsRes.data.data);
      if (statsRes.data.success) setStats(statsRes.data.data);
      if (insightsRes.data.success) setInsights(insightsRes.data.data);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (severity: string): string => {
    switch (severity) {
      case 'high': return 'bg-red-500';
      case 'medium': return 'bg-orange-500';
      case 'low': return 'bg-yellow-500';
      default: return 'bg-gray-500';
    }
  };

  const getRiskLevelColor = (level: string): string => {
    switch (level) {
      case 'high': return 'text-red-900 bg-red-50 border-red-200';
      case 'medium': return 'text-orange-900 bg-orange-50 border-orange-200';
      case 'low': return 'text-yellow-900 bg-yellow-50 border-yellow-200';
      default: return 'text-gray-900 bg-gray-50 border-gray-200';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Activity className="w-12 h-12 text-blue-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading analytics...</p>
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
              <h1 className="text-xl font-bold text-gray-900">Analytics Hub</h1>
              <p className="text-sm text-gray-500">Safety Intelligence</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(Number(e.target.value))}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-6">
        {/* Overview Stats */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
            <Activity className="w-5 h-5 mr-2 text-blue-500" />
            Overview
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <div className="text-2xl font-bold text-gray-900">
                {stats?.overview?.total || 0}
              </div>
              <div className="text-xs text-gray-500 mt-1">Total Incidents</div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <div className="text-2xl font-bold text-orange-600">
                {stats?.overview?.active || 0}
              </div>
              <div className="text-xs text-gray-500 mt-1">Active</div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <div className="text-2xl font-bold text-green-600">
                {stats?.overview?.resolved || 0}
              </div>
              <div className="text-xs text-gray-500 mt-1">Resolved</div>
            </div>
          </div>
        </div>

        {/* Proactive Insights */}
        {insights.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <Lightbulb className="w-5 h-5 mr-2 text-yellow-500" />
              Safety Insights
            </h2>
            <div className="space-y-3">
              {insights.map((insight, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-lg border-l-4 ${
                    insight.severity === 'high'
                      ? 'border-l-red-500 bg-red-50 text-red-900'
                      : insight.severity === 'medium'
                      ? 'border-l-orange-500 bg-orange-50 text-orange-900'
                      : 'border-l-green-500 bg-green-50 text-green-900'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-sm mb-1">{insight.title}</h3>
                      <p className="text-xs opacity-80">{insight.message}</p>
                    </div>
                    <Target className="w-5 h-5 text-gray-400 ml-2" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Incident Trends Chart */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
            <TrendingUp className="w-5 h-5 mr-2 text-blue-500" />
            Incident Trends
          </h2>
          <div className="bg-white rounded-lg p-4 border border-gray-200">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Incident Types Breakdown */}
        {stats?.byType && stats.byType.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <AlertTriangle className="w-5 h-5 mr-2 text-orange-500" />
              Incident Types
            </h2>
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stats.byType}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="_id" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#8b5cf6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Severity Distribution */}
        {stats?.bySeverity && stats.bySeverity.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <Shield className="w-5 h-5 mr-2 text-purple-500" />
              Severity Distribution
            </h2>
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={stats.bySeverity}
                    dataKey="count"
                    nameKey="_id"
                    cx="50%"
                    cy="50%"
                    outerRadius={70}
                    label
                  >
                    {stats.bySeverity.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Safety Hotspots */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
            <MapPin className="w-5 h-5 mr-2 text-red-500" />
            Safety Hotspots
          </h2>
          <div className="space-y-3">
            {hotspots.length === 0 ? (
              <div className="bg-white rounded-lg p-8 border border-gray-200 text-center">
                <Shield className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <p className="text-gray-600 text-sm">No major hotspots detected</p>
                <p className="text-xs text-gray-400 mt-1">The area is relatively safe</p>
              </div>
            ) : (
              hotspots.map((hotspot, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-lg border ${getRiskLevelColor(hotspot.riskLevel)}`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center mb-1">
                        <MapPin className="w-4 h-4 mr-1" />
                        <span className="font-semibold text-sm">
                          Hotspot Zone {idx + 1}
                        </span>
                      </div>
                      <p className="text-xs opacity-70">
                        {hotspot.location.lat.toFixed(4)}, {hotspot.location.lng.toFixed(4)}
                      </p>
                    </div>
                    <div className={`px-2 py-1 rounded text-xs font-medium ${getSeverityColor(hotspot.riskLevel)} text-white`}>
                      {hotspot.riskLevel.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="opacity-70">
                      {hotspot.incidentCount} incidents reported
                    </span>
                    <Clock className="w-3 h-3 opacity-50" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/dashboard">
            <Button className="w-full bg-blue-500 hover:bg-blue-600">
              Back to Dashboard
            </Button>
          </Link>
          <Link to="/report">
            <Button className="w-full bg-purple-500 hover:bg-purple-600">
              Report Incident
            </Button>
          </Link>
        </div>

        {/* Info Card */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-start">
            <Shield className="w-5 h-5 text-blue-500 mr-3 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="font-medium text-blue-900 mb-1">Data-Driven Safety</h3>
              <p className="text-sm text-blue-800">
                These analytics help identify patterns and prevent incidents before they happen. 
                Stay informed and plan safer routes.
              </p>
            </div>
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Analytics;
