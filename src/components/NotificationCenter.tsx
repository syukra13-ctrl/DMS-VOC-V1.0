import React, { useState, useEffect, useRef } from 'react';
import { Bell, Check, CheckCheck, AlertTriangle, Star, ShieldAlert, FileText, Calendar, Info, X } from 'lucide-react';

interface Notification {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  type: string;
  voc_number?: string;
  roles?: string[];
  read_by?: string[];
}

interface NotificationCenterProps {
  currentUser: { username: string; role: string };
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  onNavigateToTicket?: (route: string, ticketNum: string) => void;
}

export default function NotificationCenter({ currentUser, onShowToast, onNavigateToTicket }: NotificationCenterProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread' | 'escalated' | 'feedback'>('all');
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setNotifications(json.data);
        }
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter(n => !n.read_by?.includes(currentUser.username)).length;

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/notifications/${id}/read`, { method: 'POST' });
      if (res.ok) {
        setNotifications(prev => prev.map(n => {
          if (n.id === id) {
            const currentRead = n.read_by || [];
            return { ...n, read_by: [...currentRead, currentUser.username] };
          }
          return n;
        }));
        onShowToast('Notification marked as read.', 'success');
      }
    } catch (err) {
      onShowToast('Failed to mark notification as read.', 'error');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await fetch('/api/notifications/read-all', { method: 'POST' });
      if (res.ok) {
        setNotifications(prev => prev.map(n => {
          const currentRead = n.read_by || [];
          if (!currentRead.includes(currentUser.username)) {
            return { ...n, read_by: [...currentRead, currentUser.username] };
          }
          return n;
        }));
        onShowToast('All notifications marked as read.', 'success');
      }
    } catch (err) {
      onShowToast('Failed to mark all as read.', 'error');
    }
  };

  const filteredNotifications = notifications.filter(n => {
    const isUnread = !n.read_by?.includes(currentUser.username);
    if (filter === 'unread') return isUnread;
    if (filter === 'escalated') return n.type === 'escalated';
    if (filter === 'feedback') return n.type === 'feedback';
    return true;
  });

  const getNotificationStyles = (type: string, isUnread: boolean) => {
    const base = "p-3.5 rounded-xl border transition-all text-xs flex gap-3 relative ";
    const unreadBg = isUnread ? "bg-slate-50/70 border-slate-200/80 shadow-xs" : "bg-white border-slate-100 opacity-75";
    
    switch (type) {
      case 'escalated':
        return {
          classes: base + (isUnread ? "border-l-4 border-l-rose-500 bg-rose-50/25 border-rose-100" : "border-slate-150"),
          icon: <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
        };
      case 'over_sla':
        return {
          classes: base + (isUnread ? "border-l-4 border-l-amber-500 bg-amber-50/25 border-amber-100" : "border-slate-150"),
          icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        };
      case 'feedback':
        return {
          classes: base + (isUnread ? "border-l-4 border-l-sky-500 bg-sky-50/25 border-sky-100" : "border-slate-150"),
          icon: <Star className="w-5 h-5 text-sky-500 fill-sky-100 shrink-0 mt-0.5" />
        };
      default:
        return {
          classes: base + (isUnread ? "border-l-4 border-l-indigo-500 bg-indigo-50/25 border-indigo-100" : "border-slate-150"),
          icon: <Info className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
        };
    }
  };

  return (
    <div className="relative" ref={dropdownRef} id="notification-center-widget">
      {/* Notification Bell Trigger Button */}
      <button
        onClick={() => {
          const nextState = !isOpen;
          setIsOpen(nextState);
          if (nextState) {
            fetchNotifications();
          }
        }}
        className={`relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors focus:outline-hidden flex items-center justify-center ${isOpen ? 'bg-slate-50 border-slate-300' : ''}`}
        aria-label="Toggle notifications center"
      >
        <Bell className="w-4 h-4 text-slate-600" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white font-black text-[9px] w-5 h-5 rounded-full flex items-center justify-center border-2 border-white animate-pulse shadow-sm">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Dropdown Panel Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden flex flex-col max-h-[500px]">
          {/* Panel Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-tight">Notification Alerts</h3>
              <p className="text-[10px] text-slate-400 font-bold">{unreadCount} unread items pending</p>
            </div>
            
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllAsRead}
                  className="p-1.5 bg-white text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-2xs transition-all"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark All Read</span>
                </button>
              )}
              <button onClick={() => setIsOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Alert Quick Filter Tabs */}
          <div className="flex px-3 py-1.5 bg-slate-50 border-b border-slate-100 gap-1 text-[10px] font-bold">
            <button
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-md transition-colors ${filter === 'all' ? 'bg-slate-200 text-slate-800' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-2.5 py-1 rounded-md transition-colors ${filter === 'unread' ? 'bg-slate-200 text-slate-800' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              Unread ({unreadCount})
            </button>
            <button
              onClick={() => setFilter('escalated')}
              className={`px-2.5 py-1 rounded-md transition-colors ${filter === 'escalated' ? 'bg-slate-200 text-slate-800' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              Escalations
            </button>
            <button
              onClick={() => setFilter('feedback')}
              className={`px-2.5 py-1 rounded-md transition-colors ${filter === 'feedback' ? 'bg-slate-200 text-slate-800' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              Feedback
            </button>
          </div>

          {/* Alerts Scrollable Feed Container */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[250px] max-h-[350px]">
            {loading ? (
              <div className="space-y-2.5 animate-pulse">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="p-3 bg-slate-50 border border-slate-100 rounded-xl h-16" />
                ))}
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400 text-center gap-2">
                <Bell className="w-8 h-8 text-slate-200" />
                <div>
                  <p className="text-xs font-bold text-slate-600">No Notifications Found</p>
                  <p className="text-[10px] text-slate-400">Everything caught up under {filter} filters.</p>
                </div>
              </div>
            ) : (
              filteredNotifications.map(item => {
                const isUnread = !item.read_by?.includes(currentUser.username);
                const styles = getNotificationStyles(item.type, isUnread);

                return (
                  <div
                    key={item.id}
                    className={`${styles.classes} hover:border-slate-300 cursor-pointer`}
                    onClick={() => {
                      if (item.voc_number && onNavigateToTicket) {
                        onNavigateToTicket('detail', item.voc_number);
                        setIsOpen(false);
                      }
                    }}
                  >
                    {styles.icon}
                    
                    <div className="space-y-1 pr-6 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-800 leading-tight block truncate pr-2">{item.title}</span>
                        {item.voc_number && (
                          <span className="px-1.5 py-0.5 bg-slate-100 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded text-[9px] font-mono shrink-0 font-bold">
                            {item.voc_number}
                          </span>
                        )}
                      </div>
                      
                      <p className="text-slate-500 text-[11px] leading-normal">{item.message}</p>
                      
                      <div className="flex items-center justify-between text-[9px] text-slate-400 font-semibold pt-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.timestamp).toLocaleString()}
                        </span>
                        {isUnread && (
                          <button
                            onClick={(e) => handleMarkAsRead(item.id, e)}
                            className="text-blue-600 hover:text-blue-700 font-bold hover:underline shrink-0 flex items-center gap-0.5"
                          >
                            <Check className="w-3 h-3" /> Mark Read
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
