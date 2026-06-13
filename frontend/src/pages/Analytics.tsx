import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import {
  TrendingUp, MapPin, AlertTriangle, Shield, Activity,
  ArrowLeft, Lightbulb, Target, AlertCircle,
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

// ── Types ─────────────────────────────────────────────────────────────────────

interface TrendData  { date: string; total: number; [key: string]: any }
interface Hotspot    { location: { lat: number; lng: number }; incidentCount: number; riskLevel: 'high' | 'medium' | 'low'; incidents: Array<{ type: string; severity: string }> }
interface Stats      { overview: { total: number; active: number; resolved: number }; bySeverity: Array<{ _id: string; count: number }>; byType: Array<{ _id: string; count: number }> }
interface Insight    { type: string; title: string; message: string; severity: 'high' | 'medium' | 'low'; actionable: boolean }

// ── Constants ─────────────────────────────────────────────────────────────────

const PIE_COLORS   = ['#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
const TIME_OPTIONS = [{ value: 7, label: '7d' }, { value: 30, label: '30d' }, { value: 90, label: '90d' }];

// ── Helpers ───────────────────────────────────────────────────────────────────

const riskBadge = (level: string) => ({
  high:   { dot: 'bg-red-500',    badge: 'bg-red-100 text-red-700',    card: 'border-red-100'    },
  medium: { dot: 'bg-orange-400', badge: 'bg-orange-100 text-orange-700', card: 'border-orange-100' },
  low:    { dot: 'bg-amber-400',  badge: 'bg-amber-100 text-amber-700', card: 'border-amber-100'  },
} as Record<string, { dot: string; badge: string; card: string }>)[level] ?? { dot: 'bg-gray-400', badge: 'bg-gray-100 text-gray-700', card: 'border-gray-100' };

const insightCfg = (severity: string) => ({
  high:   { bg: 'bg-red-50 border-red-100',    icon: 'text-red-500',    title: 'text-red-900',    body: 'text-red-700'    },
  medium: { bg: 'bg-orange-50 border-orange-100', icon: 'text-orange-500', title: 'text-orange-900', body: 'text-orange-700' },
  low:    { bg: 'bg-green-50 border-green-100', icon: 'text-green-600',  title: 'text-green-900',  body: 'text-green-700'  },
} as Record<string, any>)[severity] ?? { bg: 'bg-gray-50 border-gray-100', icon: 'text-gray-500', title: 'text-gray-900', body: 'text-gray-700' };

// ── Skeleton ──────────────────────────────────────────────────────────────────

const Skeleton = () => (
  <div className="min-h-screen bg-gray-50 flex flex-col">
    <div className="bg-white border-b border-gray-100 px-4 pt-3 pb-3 flex items-center gap-3">
      <div className="w-9 h-9 rounded-xl bg-gray-100 animate-pulse" />
      <div className="space-y-1.5">
        <div className="w-28 h-4 rounded-lg bg-gray-100 animate-pulse" />
        <div className="w-20 h-3 rounded-lg bg-gray-100 animate-pulse" />
      </div>
    </div>
    <div className="px-4 pt-4 space-y-4 pb-24">
      <div className="grid grid-cols-3 gap-2">
        {[1,2,3].map(i => <div key={i} className="bg-white rounded-2xl h-24 animate-pulse" />)}
      </div>
      {[1,2,3].map(i => <div key={i} className="bg-white rounded-2xl h-48 animate-pulse" />)}
    </div>
  </div>
);

// ── Section header ─────────────────────────────────────────────────────────────

const SectionLabel = ({ icon: Icon, label, color }: { icon: React.ElementType; label: string; color: string }) => (
  <div className="flex items-center gap-2 mb-2.5">
    <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">{label}</p>
    <div className="h-px flex-1 bg-gray-100" />
    <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${color}`}>
      <Icon className="w-3.5 h-3.5 text-white" />
    </div>
  </div>
);

// ── Component ─────────────────────────────────────────────────────────────────

const Analytics: React.FC = () => {
  const [timeRange, setTimeRange] = useState(30);
  const [trends,    setTrends]    = useState<TrendData[]>([]);
  const [hotspots,  setHotspots]  = useState<Hotspot[]>([]);
  const [stats,     setStats]     = useState<Stats | null>(null);
  const [insights,  setInsights]  = useState<Insight[]>([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => { fetchAnalytics(); }, [timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) { console.error('No token found'); return; }
      const headers = { Authorization: `Bearer ${token}` };

      const [trendsRes, hotspotsRes, statsRes, insightsRes] = await Promise.all([
        api.get(`/analytics/trends?days=${timeRange}`,  { headers }),
        api.get(`/analytics/hotspots?days=${timeRange}`, { headers }),
        api.get(`/analytics/stats?days=${timeRange}`,   { headers }),
        api.get('/analytics/insights',                   { headers }),
      ]);

      if (trendsRes.data.success)    setTrends(trendsRes.data.data);
      if (hotspotsRes.data.success)  setHotspots(hotspotsRes.data.data);
      if (statsRes.data.success)     setStats(statsRes.data.data);
      if (insightsRes.data.success)  setInsights(insightsRes.data.data);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Skeleton />;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3 sticky top-0 z-20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <button className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors">
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </button>
            </Link>
            <div>
              <p className="text-[15px] font-bold text-gray-900 leading-tight">Analytics</p>
              <p className="text-[11px] text-gray-400 leading-none mt-0.5">Safety intelligence</p>
            </div>
          </div>

          {/* Time-range pill chips */}
          <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
            {TIME_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setTimeRange(opt.value)}
                className={`px-3 py-1 rounded-lg text-[12px] font-bold transition-all ${
                  timeRange === opt.value
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto pb-24 px-4 pt-4 space-y-5">

        {/* ── Overview stat cards ── */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Total',    value: stats?.overview?.total    ?? 0, iconBg: 'bg-slate-500',  valueCls: 'text-gray-900'   },
            { label: 'Active',   value: stats?.overview?.active   ?? 0, iconBg: 'bg-orange-500', valueCls: 'text-orange-600' },
            { label: 'Resolved', value: stats?.overview?.resolved ?? 0, iconBg: 'bg-green-500',  valueCls: 'text-green-600'  },
          ].map(stat => (
            <div key={stat.label} className="bg-white rounded-2xl shadow-sm px-3 py-4 flex flex-col items-center text-center">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2 ${stat.iconBg}`}>
                <Activity className="w-4 h-4 text-white" />
              </div>
              <p className={`text-[22px] font-extrabold leading-none ${stat.valueCls}`}>{stat.value}</p>
              <p className="text-[10px] font-semibold text-gray-400 mt-1 uppercase tracking-wide">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* ── Safety insights ── */}
        {insights.length > 0 && (
          <div>
            <SectionLabel icon={Lightbulb} label="Safety insights" color="bg-amber-400" />
            <div className="space-y-2">
              {insights.map((insight, idx) => {
                const cfg = insightCfg(insight.severity);
                return (
                  <div key={idx} className={`rounded-2xl border px-4 py-3.5 flex items-start gap-3 ${cfg.bg}`}>
                    <div className="flex-shrink-0 mt-0.5">
                      <Target className={`w-4 h-4 ${cfg.icon}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13px] font-bold leading-tight ${cfg.title}`}>{insight.title}</p>
                      <p className={`text-[12px] mt-0.5 leading-snug ${cfg.body}`}>{insight.message}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 capitalize ${
                      insight.severity === 'high' ? 'bg-red-100 text-red-700'
                      : insight.severity === 'medium' ? 'bg-orange-100 text-orange-700'
                      : 'bg-green-100 text-green-700'
                    }`}>
                      {insight.severity}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Incident trends (line chart) ── */}
        <div>
          <SectionLabel icon={TrendingUp} label="Incident trends" color="bg-cyan-500" />
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 pt-3.5 pb-1">
              <p className="text-[13px] font-bold text-gray-900">Daily total</p>
              <p className="text-[11px] text-gray-400">Last {timeRange} days</p>
            </div>
            <div className="px-2 pb-3">
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={trends} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                    cursor={{ stroke: '#e2e8f0' }}
                  />
                  <Line type="monotone" dataKey="total" stroke="#06b6d4" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: '#06b6d4' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* ── Incident types (bar chart) ── */}
        {stats?.byType && stats.byType.length > 0 && (
          <div>
            <SectionLabel icon={AlertTriangle} label="Incident types" color="bg-orange-500" />
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="px-4 pt-3.5 pb-1">
                <p className="text-[13px] font-bold text-gray-900">By category</p>
                <p className="text-[11px] text-gray-400">Count per incident type</p>
              </div>
              <div className="px-2 pb-3">
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={stats.byType} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="_id" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                      cursor={{ fill: '#f8fafc' }}
                    />
                    <Bar dataKey="count" fill="#06b6d4" radius={[4,4,0,0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ── Severity distribution (pie chart) ── */}
        {stats?.bySeverity && stats.bySeverity.length > 0 && (
          <div>
            <SectionLabel icon={Shield} label="Severity distribution" color="bg-violet-500" />
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="px-4 pt-3.5 pb-1">
                <p className="text-[13px] font-bold text-gray-900">By severity level</p>
                <p className="text-[11px] text-gray-400">Proportion of high / medium / low</p>
              </div>
              <div className="px-2 pb-3">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={stats.bySeverity}
                      dataKey="count"
                      nameKey="_id"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {stats.bySeverity.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ── Safety hotspots ── */}
        <div>
          <SectionLabel icon={MapPin} label="Safety hotspots" color="bg-red-500" />

          {hotspots.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-9">
              <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mb-3">
                <Shield className="w-6 h-6 text-green-500" />
              </div>
              <p className="text-[14px] font-bold text-gray-700">No hotspots detected</p>
              <p className="text-[12px] text-gray-400 mt-1">The area is relatively safe right now</p>
            </div>
          ) : (
            <div className="space-y-2">
              {hotspots.map((hotspot, idx) => {
                const risk = riskBadge(hotspot.riskLevel);
                return (
                  <div key={idx} className={`bg-white rounded-2xl border shadow-sm px-4 py-3.5 ${risk.card}`}>
                    <div className="flex items-start gap-3">
                      {/* Zone number */}
                      <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0 font-bold text-[13px] text-gray-600">
                        {idx + 1}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[13px] font-bold text-gray-900">Zone {idx + 1}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${risk.badge}`}>
                            {hotspot.riskLevel}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 font-mono">
                          {hotspot.location.lat.toFixed(4)}, {hotspot.location.lng.toFixed(4)}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <div className={`w-2 h-2 rounded-full ${risk.dot}`} />
                          <p className="text-[11px] text-gray-500 font-semibold">
                            {hotspot.incidentCount} incident{hotspot.incidentCount !== 1 ? 's' : ''} reported
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Data-driven tip ── */}
        <div className="bg-cyan-50 border border-cyan-100 rounded-2xl px-4 py-3.5 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-100 flex items-center justify-center flex-shrink-0 mt-0.5">
            <AlertCircle className="w-4 h-4 text-cyan-600" />
          </div>
          <div>
            <p className="text-[13px] font-bold text-cyan-900">Data-driven safety</p>
            <p className="text-[12px] text-cyan-700 mt-0.5 leading-snug">
              These analytics identify patterns and help prevent incidents. Stay informed and plan safer routes.
            </p>
          </div>
        </div>

        {/* ── Quick actions ── */}
        <div className="grid grid-cols-2 gap-2 pb-2">
          <Link to="/dashboard">
            <button className="w-full h-11 rounded-xl border border-gray-200 bg-white text-[13px] font-bold text-gray-700 hover:bg-gray-50 active:scale-[0.97] transition-all">
              ← Dashboard
            </button>
          </Link>
          <Link to="/report">
            <button className="w-full h-11 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 text-white text-[13px] font-bold hover:from-orange-600 hover:to-red-600 active:scale-[0.97] transition-all">
              Report incident
            </button>
          </Link>
        </div>

      </div>

      <BottomNavigation />
    </div>
  );
};

export default Analytics;
