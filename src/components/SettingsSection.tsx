import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User, Loader2, Save, Palette, Check,
  LogOut, LogIn, ChevronDown, ChevronRight, ChevronLeft, Gift,
  ShieldCheck, CreditCard, Smartphone, AlertTriangle,
  Volume2, Mic, Trash2, Globe, CheckCircle2,
  Award, LifeBuoy, Bell, Search, X, FileText, Shield, RotateCcw
} from 'lucide-react';
import { UserService } from '../services/UserService';
import { ThemeService, AppTheme } from '../services/ThemeService';
import { CloudStatsService } from '../services/CloudStatsService';
import { SubscriptionService, SubscriptionState } from '../services/SubscriptionService';
import { platformService } from '../services/PlatformService';
import { DeveloperWhitelistService } from '../services/DeveloperWhitelistService';
import { ApiService } from '../services/ApiService';
import {
  ReferralService,
  ReferralSummary,
  AppNotification,
  UserBillingState
} from '../services/ReferralService';
import { NotificationsSubMenu } from './settings/NotificationsSubMenu';
import { PaymentInfoSubMenu } from './settings/PaymentInfoSubMenu';
import { SubscriptionBatteryCard } from './settings/SubscriptionBatteryCard';
import { HelpSupportSubMenu } from './settings/HelpSupportSubMenu';
import { DeviceNotificationService } from '../services/DeviceNotificationService';
import { UserProfile, SpeakingStyle } from '../types';
import { cn } from '../lib/utils';
import { DodoPayments } from 'dodopayments-checkout';
import { SUPPORTED_LANGUAGES } from '../config/languages';

const THEMES: { id: AppTheme; name: string; color: string; desc: string; gradient?: string }[] = [
  { id: 'dark', name: 'Dark Mode', color: '#0D1117', gradient: 'linear-gradient(135deg, #0D1117 0%, #151B24 100%)', desc: 'Deep obsidian surfaces with warm orange accents' },
  { id: 'light', name: 'Light Mode', color: '#FAF6F0', gradient: 'linear-gradient(135deg, #FAF6F0 0%, #FFFFFF 100%)', desc: 'Warm linen canvas tuned for comfortable daytime reading' },
];

type SettingsDetailKey =
  | 'account'
  | 'notifications'
  | 'payment_info'
  | 'membership'
  | 'language'
  | 'voice'
  | 'appearance'
  | 'help_support';

interface SettingsMenuItem {
  id: string;
  label: string;
  subtitle?: string;
  keywords: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  detailKey?: SettingsDetailKey;
  trailingText?: string;
  trailingAccent?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  kind?: 'nav' | 'toggle' | 'action';
  toggleValue?: boolean;
  onClick?: () => void;
}

interface SettingsMenuGroup {
  id: string;
  title: string;
  items: SettingsMenuItem[];
}

export interface SettingsSectionProps {
  currentLanguage: string;
  onLanguageChange: (lang: string, level?: string) => void;
  level: string;
  onLevelChange: (level: string) => void;
  speakingStyle: SpeakingStyle;
  onSpeakingStyleChange: (style: SpeakingStyle) => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  autoMicOnDelay: number;
  onAutoMicOnDelayChange: (delay: number) => void;
  isAutoMode: boolean;
  onAutoModeChange: (isAuto: boolean) => void;
  onOpenAdminConsole?: () => void;
  onResetProgress?: () => void;
  onViewLegal?: (doc: 'terms' | 'privacy') => void;
  onOpenSupport?: (initialView?: 'list' | 'create') => void;
}

const DETAIL_META: Record<SettingsDetailKey, { title: string; subtitle: string }> = {
  account: {
    title: 'Account & Goals',
    subtitle: 'Profile details, cloud sync, and personal learning motivation'
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'Referral milestones, payment receipts, and support updates'
  },
  payment_info: {
    title: 'Payment Info & Referrals',
    subtitle: 'Next billing cycle estimate, GST breakdown, and invite rewards'
  },
  membership: {
    title: 'Pro Membership',
    subtitle: 'Manage your Talky Bean Pro plan and free trial eligibility'
  },
  language: {
    title: 'Language & Proficiency',
    subtitle: 'Target study language, proficiency tier, and speaking tone'
  },
  voice: {
    title: 'Voice & Speech Practice',
    subtitle: 'Playback cadence, response pause, and hands-free microphone'
  },
  appearance: {
    title: 'Appearance',
    subtitle: 'Choose the visual theme that feels best on your eyes'
  },
  help_support: {
    title: 'Help and Support',
    subtitle: 'Instant AI Support Assistant, complaint registration, and ticket tracking'
  }
};

export function SettingsSection({
  currentLanguage,
  onLanguageChange,
  level,
  onLevelChange,
  speakingStyle,
  onSpeakingStyleChange,
  speed,
  onSpeedChange,
  autoMicOnDelay,
  onAutoMicOnDelayChange,
  isAutoMode,
  onAutoModeChange,
  onOpenAdminConsole,
  onResetProgress,
  onViewLegal,
  onOpenSupport
}: SettingsSectionProps) {
  const isAdmin = DeveloperWhitelistService.isAdmin();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [goals, setGoals] = useState('');
  const [isUpdatingGoals, setIsUpdatingGoals] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Settings updated');
  const [currentTheme, setCurrentTheme] = useState<AppTheme>(ThemeService.getTheme());
  const [currentUser, setCurrentUser] = useState<any>(CloudStatsService.getCurrentUser());
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);

  // Instagram / Reddit style list navigation state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDetail, setActiveDetail] = useState<SettingsDetailKey>('account');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Mandatory confirmation modal for curriculum / style / voice control changes
  const [pendingSettingChange, setPendingSettingChange] = useState<{
    type: 'language' | 'level' | 'tone' | 'speed' | 'delay';
    newValue: any;
    label: string;
    currentValue: string;
    targetLangCode?: string;
    targetLevelCode?: string;
  } | null>(null);

  const [tempSpeed, setTempSpeed] = useState<number>(speed);
  const [tempDelay, setTempDelay] = useState<number>(autoMicOnDelay);

  useEffect(() => {
    setTempSpeed(speed);
  }, [speed]);

  useEffect(() => {
    setTempDelay(autoMicOnDelay);
  }, [autoMicOnDelay]);

  // Account Deletion state (Apple Guideline 5.1.1(v) & Google Play Compliance)
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Subscription & Payment state
  const [subscription, setSubscription] = useState<SubscriptionState>(SubscriptionService.getSubscriptionState());
  const [showConcurrentAlert, setShowConcurrentAlert] = useState(false);
  const [trialLoading, setTrialLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [showUnsubscribeModal, setShowUnsubscribeModal] = useState(false);
  const [unsubscribeLoading, setUnsubscribeLoading] = useState(false);

  // Referrals, Billing & Real-time Notifications state
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [liveSseConnected, setLiveSseConnected] = useState(false);
  const [lastBillingPulseAt, setLastBillingPulseAt] = useState(0);

  const triggerNotification = (msg: string) => {
    setSuccessMessage(msg);
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2600);
  };

  const loadReferralSummary = async () => {
    if (!CloudStatsService.getCurrentUser()) return;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await ReferralService.getSummary();
      setReferralSummary(data);
      setUnreadNotifications(data.unreadNotificationCount);
    } catch (err: any) {
      setSummaryError(err?.message || 'Unable to load payment and referral info.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const loadNotificationsInbox = async () => {
    if (!CloudStatsService.getCurrentUser()) return;
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const data = await ReferralService.getNotifications();
      setNotifications(data.notifications);
      setUnreadNotifications(data.unreadCount);
    } catch (err: any) {
      setNotificationsError(err?.message || 'Unable to load notifications.');
    } finally {
      setNotificationsLoading(false);
    }
  };

  const handleMarkNotificationsRead = async (ids?: string[]) => {
    try {
      await ReferralService.markNotificationsRead(ids);
      setNotifications((prev) =>
        prev.map((n) => (!ids || ids.includes(n.id) ? { ...n, is_read: true } : n))
      );
      setUnreadNotifications((prev) =>
        !ids ? 0 : Math.max(0, prev - ids.length)
      );
    } catch (err: any) {
      triggerNotification(err?.message || 'Could not update read status.');
    }
  };

  // Real-time SSE listener & initial fetch for Payment Info + Notifications
  useEffect(() => {
    if (!currentUser) {
      setReferralSummary(null);
      setNotifications([]);
      setUnreadNotifications(0);
      setLiveSseConnected(false);
      return;
    }

    void loadReferralSummary();
    void loadNotificationsInbox();

    const unsubscribe = ReferralService.subscribeRealtime({
      onConnectionChange: (connected) => setLiveSseConnected(connected),
      onBillingUpdate: (nextBilling: UserBillingState) => {
        setLastBillingPulseAt(Date.now());
        setReferralSummary((prev) =>
          prev
            ? { ...prev, billingState: nextBilling }
            : prev
        );
        void loadReferralSummary();
      },
      onNewNotification: (incoming: AppNotification) => {
        setNotifications((prev) => {
          if (prev.some((item) => item.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
        if (!incoming.is_read) {
          setUnreadNotifications((prev) => prev + 1);
        }
        triggerNotification(incoming.title);
        void DeviceNotificationService.deliverPhoneNotification(incoming);
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadReferralSummary();
        void loadNotificationsInbox();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    const syncLocalProfile = () => {
      const p = UserService.getProfile();
      if (p) {
        setProfile(p);
        setGoals(p.goals || '');
      }
    };
    syncLocalProfile();
    window.addEventListener('user_profile_updated', syncLocalProfile);

    try {
      DodoPayments.Initialize({
        mode: 'test',
        displayType: 'overlay'
      });
    } catch (e) {
      console.warn('[DodoPayments SDK]: Initialize notice:', e);
    }

    CloudStatsService.setOnLoggedOutElsewhere(() => {
      setShowConcurrentAlert(true);
    });

    const handleSubChange = () => {
      setSubscription(SubscriptionService.getSubscriptionState());
    };
    window.addEventListener('subscription_change', handleSubChange);

    CloudStatsService.init((u) => {
      setCurrentUser(u);
      setSubscription(SubscriptionService.getSubscriptionState());

      SubscriptionService.checkDeviceTrialEligibility().then((eligible) => {
        if (!eligible) {
          setSubscription(SubscriptionService.getSubscriptionState());
        }
      });
    });

    return () => {
      window.removeEventListener('user_profile_updated', syncLocalProfile);
      window.removeEventListener('subscription_change', handleSubChange);
    };
  }, []);

  const openDetailSection = (key: SettingsDetailKey) => {
    setActiveDetail(key);
    setMobileDetailOpen(true);
    if (key === 'notifications' && currentUser) {
      void loadNotificationsInbox();
    } else if (key === 'payment_info' && currentUser) {
      void loadReferralSummary();
    }
  };

  const handleStartTrial = async () => {
    setTrialLoading(true);
    try {
      await SubscriptionService.startFreeTrial();
      setSubscription(SubscriptionService.getSubscriptionState());
      triggerNotification('14-Day Free Trial activated! Enjoy full Pro access.');
    } catch (err: any) {
      triggerNotification(err?.message || 'Failed to activate trial.');
    } finally {
      setTrialLoading(false);
    }
  };

  const handleStartCheckout = async (planId: 'pro_monthly' | 'pro_yearly' = 'pro_monthly') => {
    setCheckoutLoading(true);
    try {
      if (platformService.isAndroid()) {
        SubscriptionService.toggleSubscription(true, 'google_play');
        setSubscription(SubscriptionService.getSubscriptionState());
        triggerNotification('Google Play Pro Membership activated!');
        return;
      }
      if (platformService.isIOS()) {
        SubscriptionService.toggleSubscription(true, 'apple_store');
        setSubscription(SubscriptionService.getSubscriptionState());
        triggerNotification('Apple App Store Pro Membership activated!');
        return;
      }

      const data = await ApiService.createCheckoutSession(planId);
      if (data.checkoutUrl) {
        if (data.isSandbox && data.environment !== 'live_mode') {
          SubscriptionService.toggleSubscription(true, 'stripe');
          setSubscription(SubscriptionService.getSubscriptionState());
          triggerNotification('Pro Membership activated successfully (Sandbox Mode)!');
        } else {
          try {
            DodoPayments.Checkout.open({ checkoutUrl: data.checkoutUrl });
          } catch {
            window.location.href = data.checkoutUrl;
          }
        }
      }
    } catch (err: any) {
      triggerNotification(err?.message || 'Checkout failed. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleConfirmUnsubscribe = async () => {
    setUnsubscribeLoading(true);
    try {
      if (currentUser) {
        await ReferralService.cancelSubscription(subscription.platform);
      }
      SubscriptionService.toggleSubscription(false, 'none');
      setSubscription(SubscriptionService.getSubscriptionState());
      setShowUnsubscribeModal(false);
      triggerNotification('Membership subscription cancelled successfully.');
      if (currentUser) {
        void loadReferralSummary();
      }
    } catch (err: any) {
      triggerNotification(err?.message || 'Failed to cancel subscription.');
    } finally {
      setUnsubscribeLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      await CloudStatsService.login();
    } catch (err: any) {
      triggerNotification(err?.message || 'Sign-in failed. Please use email & password on mobile.');
    }
  };

  const handleLogout = async () => {
    await CloudStatsService.logout();
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Please type DELETE to confirm account deletion.');
      return;
    }
    setDeleteError('');
    setIsDeletingAccount(true);
    try {
      await CloudStatsService.deleteAccount();
      setShowDeleteAccountModal(false);
      triggerNotification('Account permanently deleted. Refreshing...');
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      console.error('Account deletion failed:', err);
      setDeleteError(err?.message || 'Failed to delete account. Please try again.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleUpdateGoals = async () => {
    if (!goals.trim() || isUpdatingGoals) return;
    setIsUpdatingGoals(true);
    try {
      const updated = await UserService.updateGoals(goals);
      setProfile(updated);
      triggerNotification('Learning goals saved successfully!');
    } catch (error) {
      console.error('Failed to update goals:', error);
      triggerNotification('Failed to update goals');
    } finally {
      setIsUpdatingGoals(false);
    }
  };

  const handleThemeChange = (theme: AppTheme) => {
    ThemeService.setTheme(theme);
    setCurrentTheme(theme);
    triggerNotification(`Switched to ${theme === 'dark' ? 'Dark' : 'Light'} Mode`);
  };

  const currentLangConfig = SUPPORTED_LANGUAGES.find(l => l.code === currentLanguage) || SUPPORTED_LANGUAGES[0];
  const discountPct = referralSummary?.billingState?.effective_discount_pct || 0;

  // Structured Instagram / Reddit style menu groups
  const menuGroups: SettingsMenuGroup[] = useMemo(() => {
    const groups: SettingsMenuGroup[] = [
      {
        id: 'account_billing',
        title: 'Account & Billing',
        items: [
          {
            id: 'account',
            label: 'Account & Goals',
            subtitle: 'Profile details, learning bio & sync',
            keywords: 'account profile bio goals motivation email name user',
            icon: User,
            detailKey: 'account',
            kind: 'nav',
            onClick: () => openDetailSection('account')
          },
          {
            id: 'notifications',
            label: 'Notifications',
            subtitle: 'Referrals, payments & support alerts',
            keywords: 'notifications inbox alerts bell referrals payments complaints',
            icon: Bell,
            detailKey: 'notifications',
            trailingText: unreadNotifications > 0 ? `${unreadNotifications > 99 ? '99+' : unreadNotifications} new` : undefined,
            trailingAccent: unreadNotifications > 0,
            kind: 'nav',
            onClick: () => openDetailSection('notifications')
          },
          {
            id: 'payment_info',
            label: 'Payment Info & Referrals',
            subtitle: 'Live bill, GST breakdown & share link',
            keywords: 'payment billing referrals discount coupon invite gst tax invoice revenuecat dodo',
            icon: CreditCard,
            detailKey: 'payment_info',
            trailingText: discountPct > 0 ? `${discountPct}% off` : undefined,
            trailingAccent: discountPct > 0,
            kind: 'nav',
            onClick: () => openDetailSection('payment_info')
          },
          {
            id: 'membership',
            label: 'Pro Membership',
            subtitle: 'Subscription plan & 14-day free trial',
            keywords: 'pro membership subscription plan trial upgrade cancel billing',
            icon: Award,
            detailKey: 'membership',
            trailingText: subscription.isActive ? 'Active' : 'Free',
            trailingAccent: subscription.isActive,
            kind: 'nav',
            onClick: () => openDetailSection('membership')
          }
        ]
      },
      {
        id: 'learning_voice',
        title: 'Learning & Voice',
        items: [
          {
            id: 'language',
            label: 'Language & Proficiency',
            subtitle: `${currentLangConfig.flag} ${currentLangConfig.name} · ${level} · ${speakingStyle}`,
            keywords: 'language cefr level proficiency curriculum tone style formal casual german french spanish',
            icon: Globe,
            detailKey: 'language',
            kind: 'nav',
            onClick: () => openDetailSection('language')
          },
          {
            id: 'voice',
            label: 'Voice & Speech Practice',
            subtitle: `Pace ${speed.toFixed(1)}x · Delay ${autoMicOnDelay.toFixed(1)}s`,
            keywords: 'voice speech pace speed delay slider audio playback bean',
            icon: Volume2,
            detailKey: 'voice',
            kind: 'nav',
            onClick: () => openDetailSection('voice')
          },
          {
            id: 'auto_mic',
            label: 'Auto-Mic Listening',
            subtitle: 'Open mic automatically after Bean speaks',
            keywords: 'auto mic microphone listening hands free toggle switch',
            icon: Mic,
            kind: 'toggle',
            toggleValue: isAutoMode,
            onClick: () => {
              onAutoModeChange(!isAutoMode);
              triggerNotification(`Auto-Mic ${!isAutoMode ? 'Enabled' : 'Disabled'}`);
            }
          }
        ]
      },
      {
        id: 'preferences',
        title: 'App Preferences',
        items: [
          {
            id: 'appearance',
            label: 'Appearance',
            subtitle: 'Display theme & surface contrast',
            keywords: 'appearance theme dark mode light mode color display',
            icon: Palette,
            detailKey: 'appearance',
            trailingText: currentTheme === 'dark' ? 'Dark' : 'Light',
            kind: 'nav',
            onClick: () => openDetailSection('appearance')
          }
        ]
      },
      {
        id: 'support_legal',
        title: 'Support & About',
        items: [
          {
            id: 'support',
            label: 'Help and Support',
            subtitle: 'AI Support Chatbot, complaints & tickets',
            keywords: 'help support chatbot ai assistant complaints ticket contact report issue',
            icon: LifeBuoy,
            detailKey: 'help_support',
            kind: 'nav',
            onClick: () => openDetailSection('help_support')
          },
          {
            id: 'terms',
            label: 'Terms of Use',
            subtitle: 'EULA, referral terms & tax disclosure',
            keywords: 'terms eula legal conditions agreement',
            icon: FileText,
            kind: 'action',
            onClick: () => (onViewLegal ? onViewLegal('terms') : (window.location.href = '/terms'))
          },
          {
            id: 'privacy',
            label: 'Privacy Policy',
            subtitle: 'How your account and speech data are handled',
            keywords: 'privacy policy data protection security',
            icon: Shield,
            kind: 'action',
            onClick: () => (onViewLegal ? onViewLegal('privacy') : (window.location.href = '/privacy'))
          }
        ]
      }
    ];

    if (isAdmin && onOpenAdminConsole) {
      groups.push({
        id: 'admin',
        title: 'Administration',
        items: [
          {
            id: 'admin_console',
            label: 'Developer Whitelist Controller',
            subtitle: 'Manage token limits & admin access',
            keywords: 'admin developer whitelist controller console',
            icon: ShieldCheck,
            tone: 'accent',
            kind: 'action',
            onClick: onOpenAdminConsole
          }
        ]
      });
    }

    groups.push({
      id: 'data_login',
      title: 'Data & Login',
      items: [
        {
          id: 'reset_local',
          label: 'Reset Local Learning Data',
          subtitle: 'Clear cached words & local history',
          keywords: 'reset clear cache local data history',
          icon: RotateCcw,
          kind: 'action',
          onClick: () => setShowResetConfirmModal(true)
        },
        {
          id: 'delete_account',
          label: 'Delete Account & Cloud Data',
          subtitle: currentUser
            ? 'Permanently erase account & cloud records'
            : 'Sign in first to delete cloud data',
          keywords: 'delete account remove erase gdpr permanent',
          icon: Trash2,
          tone: 'danger',
          kind: 'action',
          onClick: () => {
            if (currentUser) {
              setDeleteConfirmText('');
              setDeleteError('');
              setShowDeleteAccountModal(true);
            } else {
              void handleLogin();
            }
          }
        },
        currentUser
          ? {
              id: 'logout',
              label: 'Log Out',
              subtitle: currentUser.email || 'End current session on this device',
              keywords: 'log out logout sign out exit session',
              icon: LogOut,
              tone: 'danger',
              kind: 'action',
              onClick: () => void handleLogout()
            }
          : {
              id: 'login',
              label: 'Sign In',
              subtitle: 'Sync progress, referrals & billing across devices',
              keywords: 'sign in login sync cloud account',
              icon: LogIn,
              tone: 'accent',
              kind: 'action',
              onClick: () => void handleLogin()
            }
      ]
    });

    return groups;
  }, [
    unreadNotifications,
    discountPct,
    subscription.isActive,
    currentLangConfig,
    level,
    speakingStyle,
    speed,
    autoMicOnDelay,
    isAutoMode,
    currentTheme,
    isAdmin,
    onOpenAdminConsole,
    currentUser
  ]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menuGroups;
    return menuGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
            item.keywords.includes(q) ||
            group.title.toLowerCase().includes(q)
        )
      }))
      .filter((group) => group.items.length > 0);
  }, [menuGroups, searchQuery]);

  const activeMeta = DETAIL_META[activeDetail];

  const renderDetailContent = () => {
    switch (activeDetail) {
      case 'account':
        return (
          <div className="space-y-6 text-left">
            {/* Profile Summary Card */}
            <div className="bg-card-bg border border-app-border rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-2xl bg-card-soft border border-app-border flex items-center justify-center overflow-hidden shrink-0">
                    {currentUser?.photoURL ? (
                      <img
                        src={currentUser.photoURL}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        alt="Profile Avatar"
                      />
                    ) : (
                      <User size={28} className="text-accent" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <h3 className="text-lg font-bold tracking-tight text-text-main truncate">
                      {currentUser?.displayName || profile?.name || 'Talky Bean Learner'}
                    </h3>
                    <p className="text-xs text-text-muted truncate">
                      {currentUser?.email || 'Not signed in · Local mode'}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-text-muted pt-0.5">
                      <span>{currentLangConfig.flag} {currentLangConfig.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{level}</span>
                      <span aria-hidden="true">·</span>
                      <span className={subscription.isActive ? 'text-emerald-500 font-semibold' : ''}>
                        {subscription.isActive ? 'Pro Member' : 'Free Plan'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {currentUser ? (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <LogOut size={14} />
                      <span>Log Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLogin}
                      className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <LogIn size={14} />
                      <span>Sign In</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Personal Learning Goals */}
            <div className="bg-card-bg border border-app-border rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Personal Learning Goals</h4>
                  <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                    Bean adapts practice scenarios and feedback around your motivation. This sharing of your personal goals will help us generate custom modules and a more personalized experience for you.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-text-muted shrink-0">
                  {goals.split(/\s+/).filter(Boolean).length} / 250 words
                </span>
              </div>

              <textarea
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="Share your goals and why you are learning this language (e.g., travel, business meetings, daily conversation, exams)..."
                className="w-full h-32 bg-input-bg border border-app-border rounded-xl p-4 text-sm text-text-main placeholder:text-text-muted/60 focus:border-[#FF6B00] outline-none transition-colors resize-none"
                maxLength={1500}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleUpdateGoals}
                  disabled={isUpdatingGoals || !goals.trim()}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isUpdatingGoals ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>Save Goals</span>
                </button>
              </div>
            </div>
          </div>
        );

      case 'notifications':
        return currentUser ? (
          <NotificationsSubMenu
            notifications={notifications}
            unreadCount={unreadNotifications}
            loading={notificationsLoading}
            error={notificationsError}
            onRefresh={() => void loadNotificationsInbox()}
            onMarkRead={handleMarkNotificationsRead}
            onOpenPaymentInfo={() => openDetailSection('payment_info')}
            onOpenSupport={onOpenSupport}
            onToast={triggerNotification}
          />
        ) : (
          <div className="bg-card-bg border border-app-border rounded-2xl p-8 text-center space-y-3">
            <Bell size={24} className="mx-auto text-[#FF6B00]" />
            <h3 className="text-base font-bold text-text-main">Sign in to view Notifications</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto leading-relaxed">
              Track team announcements, referral sign-ups, +30% discount unlocks, billing confirmations, and support replies in real time.
            </p>
            <button
              type="button"
              onClick={handleLogin}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold cursor-pointer"
            >
              Sign In
            </button>
          </div>
        );

      case 'payment_info':
        return currentUser ? (
          <div className="space-y-5">
            <SubscriptionBatteryCard
              summary={referralSummary}
              subscription={subscription}
              loading={summaryLoading}
              isSignedIn={Boolean(currentUser)}
              onRefresh={() => void loadReferralSummary()}
              onToast={triggerNotification}
              onRequireSignIn={() => void handleLogin()}
            />
            <PaymentInfoSubMenu
              summary={referralSummary}
              loading={summaryLoading}
              error={summaryError}
              liveConnected={liveSseConnected}
              lastPulseTimestamp={lastBillingPulseAt}
              onRefresh={() => void loadReferralSummary()}
              onViewTerms={() => (onViewLegal ? onViewLegal('terms') : (window.location.href = '/terms'))}
              onManageSubscription={() => {
                if (subscription.isActive) {
                  setShowUnsubscribeModal(true);
                } else {
                  void handleStartCheckout('pro_monthly');
                }
              }}
              onToast={triggerNotification}
            />
          </div>
        ) : (
          <div className="space-y-5">
            <SubscriptionBatteryCard
              summary={null}
              subscription={subscription}
              isSignedIn={false}
              onToast={triggerNotification}
              onRequireSignIn={() => void handleLogin()}
            />
            <div className="bg-card-bg border border-app-border rounded-2xl p-8 text-center space-y-3">
              <CreditCard size={24} className="mx-auto text-[#FF6B00]" />
              <h3 className="text-base font-bold text-text-main">Sign in to view Payment Info & Referrals</h3>
              <p className="text-xs text-text-muted max-w-sm mx-auto leading-relaxed">
                Get your personal referral link, share via your device share sheet, and watch your next monthly bill drop up to 100% off in real time.
              </p>
              <button
                type="button"
                onClick={handleLogin}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        );

      case 'membership':
        return (
          <div className="space-y-5 text-left">
            <div className="relative overflow-hidden rounded-2xl p-6 bg-gradient-to-br from-[#161922] via-[#1C212E] to-[#11151D] text-white border border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="space-y-2 max-w-md">
                  <div className="flex items-center gap-2 text-xs text-orange-300 font-medium">
                    <span>Talky Bean Pro</span>
                    <span aria-hidden="true">·</span>
                    <span>{subscription.isActive ? 'Active Member' : 'Full Access Plan'}</span>
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-white">
                    Unlimited AI Voice & Fluency Practice
                  </h3>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Unlimited live AI voice conversations, instant pronunciation feedback, adaptive reading modules, and custom scenario simulations.
                  </p>
                  <div className="pt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold font-mono tabular-nums text-white">₹399</span>
                    <span className="text-xs text-zinc-400">/ month + applicable GST</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 shrink-0 min-w-[168px]">
                  {subscription.isActive ? (
                    <button
                      type="button"
                      onClick={() => setShowUnsubscribeModal(true)}
                      className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/15 border border-white/15 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Manage or Cancel Plan
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={checkoutLoading}
                        onClick={() => handleStartCheckout('pro_monthly')}
                        className="min-h-[44px] px-5 py-2.5 bg-[#FF6B00] hover:bg-[#FF8533] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                      >
                        {checkoutLoading ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
                        <span>Subscribe Pro</span>
                      </button>
                      <button
                        type="button"
                        disabled={trialLoading || subscription.trialUsed}
                        onClick={handleStartTrial}
                        className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/15 border border-white/15 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                      >
                        <Gift size={14} />
                        <span>{subscription.trialUsed ? 'Trial Already Used' : 'Start 14-Day Free Trial'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-card-bg border border-app-border rounded-2xl overflow-hidden divide-y divide-app-border/60">
              <button
                type="button"
                onClick={() => openDetailSection('payment_info')}
                className="w-full min-h-[58px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-card-soft/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Gift size={18} className="text-[#FF6B00] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text-main truncate">Referral Discounts & Billing Breakdown</p>
                    <p className="text-xs text-text-muted truncate">
                      Earn +30% off per active paying friend, capped at 100% off base plan
                    </p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-text-muted shrink-0" />
              </button>
            </div>
          </div>
        );

      case 'language':
        return (
          <div className="space-y-6 text-left">
            {/* Target Language List */}
            <div className="bg-card-bg border border-app-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Target Language</h4>
                  <p className="text-xs text-text-muted mt-0.5">
                    Currently studying {currentLangConfig.flag} {currentLangConfig.name} ({currentLangConfig.nativeName})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const isSelected = currentLanguage === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      disabled={lang.isLocked}
                      onClick={() => {
                        if (isSelected) return;
                        setPendingSettingChange({
                          type: 'language',
                          newValue: lang.code,
                          label: `${lang.flag} ${lang.name} (${lang.nativeName})`,
                          currentValue: `${currentLangConfig.flag} ${currentLangConfig.name}`,
                          targetLangCode: lang.code,
                          targetLevelCode: lang.levels[0]?.code || 'A1'
                        });
                      }}
                      className={cn(
                        'min-h-[54px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-colors text-left cursor-pointer',
                        isSelected
                          ? 'bg-[#FF6B00] text-white border-transparent'
                          : 'bg-card-soft/60 border-app-border text-text-main hover:border-[#FF6B00]/50 hover:bg-card-soft',
                        lang.isLocked && 'opacity-40 cursor-not-allowed grayscale'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <p className={cn('text-xs font-bold truncate', isSelected ? 'text-white' : 'text-text-main')}>
                            {lang.name}
                          </p>
                          <p className={cn('text-[11px] truncate', isSelected ? 'text-white/80' : 'text-text-muted')}>
                            {lang.nativeName}
                          </p>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 size={16} className="text-white shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Proficiency Level Selector */}
            <div className="bg-card-bg border border-app-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Proficiency Level</h4>
                  <p className="text-xs text-text-muted mt-0.5">
                    {currentLangConfig.framework} curriculum target · Currently {level}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {(currentLangConfig.levels || []).map((lvl) => {
                  const isSelected = level === lvl.code;
                  return (
                    <button
                      key={lvl.code}
                      type="button"
                      onClick={() => {
                        if (isSelected) return;
                        setPendingSettingChange({
                          type: 'level',
                          newValue: lvl.code,
                          label: `CEFR ${lvl.code} (${lvl.name || lvl.label})`,
                          currentValue: `CEFR ${level}`
                        });
                      }}
                      className={cn(
                        'min-h-[58px] py-2.5 px-1.5 rounded-xl border transition-colors flex flex-col items-center justify-center text-center cursor-pointer',
                        isSelected
                          ? 'bg-[#FF6B00] text-white border-transparent'
                          : 'bg-card-soft/60 border-app-border text-text-muted hover:text-text-main hover:border-[#FF6B00]/40'
                      )}
                    >
                      <span className={cn('text-sm font-bold font-mono tabular-nums', isSelected ? 'text-white' : 'text-text-main')}>
                        {lvl.label}
                      </span>
                      <span className={cn('text-[10px] truncate max-w-full mt-0.5', isSelected ? 'text-white/90' : 'text-text-muted')}>
                        {lvl.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Conversation Tone & Style */}
            <div className="bg-card-bg border border-app-border rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-text-main">Conversation Tone & Style</h4>
                <p className="text-xs text-text-muted mt-0.5">
                  {speakingStyle === 'Formal'
                    ? 'Polite, structured, standard grammar'
                    : 'Casual, natural idioms, everyday phrasing'}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-card-soft border border-app-border rounded-xl shrink-0">
                {(['Formal', 'Casual'] as SpeakingStyle[]).map((style) => {
                  const isSelected = speakingStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => {
                        if (isSelected) return;
                        setPendingSettingChange({
                          type: 'tone',
                          newValue: style,
                          label: style === 'Formal' ? 'Polite / Formal' : 'Casual / Slang',
                          currentValue: speakingStyle === 'Formal' ? 'Polite / Formal' : 'Casual / Slang'
                        });
                      }}
                      className={cn(
                        'min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        isSelected
                          ? 'bg-[#FF6B00] text-white'
                          : 'text-text-muted hover:text-text-main'
                      )}
                    >
                      {style === 'Formal' ? 'Polite / Formal' : 'Casual / Slang'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'voice':
        return (
          <div className="bg-card-bg border border-app-border rounded-2xl divide-y divide-app-border/60 text-left">
            {/* Voice Pace */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Voice Pace</h4>
                  <p className="text-xs text-text-muted mt-0.5">Bean speech playback cadence</p>
                </div>
                <span className="font-mono tabular-nums font-bold text-sm text-[#FF6B00]">
                  {tempSpeed.toFixed(1)}x
                </span>
              </div>

              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.1"
                value={tempSpeed}
                onChange={(e) => setTempSpeed(parseFloat(e.target.value))}
                onPointerUp={(e) => {
                  const val = parseFloat(e.currentTarget.value);
                  setTempSpeed(val);
                  if (val !== speed && !pendingSettingChange) {
                    setPendingSettingChange({
                      type: 'speed',
                      currentValue: `${speed.toFixed(1)}x`,
                      newValue: val,
                      label: `${val.toFixed(1)}x`
                    });
                  }
                }}
                onKeyUp={(e) => {
                  const val = parseFloat(e.currentTarget.value);
                  setTempSpeed(val);
                  if (val !== speed && !pendingSettingChange) {
                    setPendingSettingChange({
                      type: 'speed',
                      currentValue: `${speed.toFixed(1)}x`,
                      newValue: val,
                      label: `${val.toFixed(1)}x`
                    });
                  }
                }}
                className="w-full h-2 bg-card-soft rounded-lg appearance-none cursor-pointer accent-[#FF6B00]"
              />

              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: 0.8, label: 'Slow (0.8x)' },
                  { val: 1.0, label: 'Natural (1.0x)' },
                  { val: 1.2, label: 'Fast (1.2x)' }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => {
                      if (preset.val !== speed) {
                        setTempSpeed(preset.val);
                        setPendingSettingChange({
                          type: 'speed',
                          currentValue: `${speed.toFixed(1)}x`,
                          newValue: preset.val,
                          label: preset.label
                        });
                      }
                    }}
                    className={cn(
                      'min-h-[38px] px-2 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                      speed === preset.val
                        ? 'bg-[#FF6B00]/15 border-[#FF6B00]/40 text-[#FF6B00]'
                        : 'bg-card-soft/60 border-app-border text-text-muted hover:text-text-main'
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Response Delay */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Response Delay</h4>
                  <p className="text-xs text-text-muted mt-0.5">Pause before Bean speaks back</p>
                </div>
                <span className="font-mono tabular-nums font-bold text-sm text-text-main">
                  {tempDelay.toFixed(1)}s
                </span>
              </div>

              <input
                type="range"
                min="1.0"
                max="10.0"
                step="0.5"
                value={tempDelay}
                onChange={(e) => setTempDelay(parseFloat(e.target.value))}
                onPointerUp={(e) => {
                  const val = parseFloat(e.currentTarget.value);
                  setTempDelay(val);
                  if (val !== autoMicOnDelay && !pendingSettingChange) {
                    setPendingSettingChange({
                      type: 'delay',
                      currentValue: `${autoMicOnDelay.toFixed(1)}s`,
                      newValue: val,
                      label: `${val.toFixed(1)}s`
                    });
                  }
                }}
                onKeyUp={(e) => {
                  const val = parseFloat(e.currentTarget.value);
                  setTempDelay(val);
                  if (val !== autoMicOnDelay && !pendingSettingChange) {
                    setPendingSettingChange({
                      type: 'delay',
                      currentValue: `${autoMicOnDelay.toFixed(1)}s`,
                      newValue: val,
                      label: `${val.toFixed(1)}s`
                    });
                  }
                }}
                className="w-full h-2 bg-card-soft rounded-lg appearance-none cursor-pointer accent-[#FF6B00]"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { val: 1.0, label: '1s Quick', full: '1.0s (Quick)' },
                  { val: 3.0, label: '3s Natural', full: '3.0s (Natural)' },
                  { val: 6.0, label: '6s Relaxed', full: '6.0s (Relaxed)' },
                  { val: 10.0, label: '10s Pensive', full: '10.0s (Pensive)' }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => {
                      if (preset.val !== autoMicOnDelay) {
                        setTempDelay(preset.val);
                        setPendingSettingChange({
                          type: 'delay',
                          currentValue: `${autoMicOnDelay.toFixed(1)}s`,
                          newValue: preset.val,
                          label: preset.full
                        });
                      }
                    }}
                    className={cn(
                      'min-h-[38px] px-2 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                      autoMicOnDelay === preset.val
                        ? 'bg-[#FF6B00]/15 border-[#FF6B00]/40 text-[#FF6B00]'
                        : 'bg-card-soft/60 border-app-border text-text-muted hover:text-text-main'
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto-Mic Toggle */}
            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-text-main">Auto-Mic Listening Mode</h4>
                <p className="text-xs text-text-muted mt-0.5">
                  Automatically open microphone after Bean completes speech
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isAutoMode}
                onClick={() => {
                  onAutoModeChange(!isAutoMode);
                  triggerNotification(`Auto-Mic ${!isAutoMode ? 'Enabled' : 'Disabled'}`);
                }}
                className={cn(
                  'w-12 h-7 rounded-full p-1 transition-colors duration-200 cursor-pointer flex items-center shrink-0',
                  isAutoMode ? 'bg-[#FF6B00] justify-end' : 'bg-app-border justify-start'
                )}
              >
                <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                  className="w-5 h-5 rounded-full bg-white shadow-sm"
                />
              </button>
            </div>
          </div>
        );

      case 'appearance':
        return (
          <div className="bg-card-bg border border-app-border rounded-2xl overflow-hidden divide-y divide-app-border/60 text-left">
            {THEMES.map((theme) => {
              const isSelected = currentTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => handleThemeChange(theme.id)}
                  className="w-full min-h-[76px] px-5 py-4 flex items-center justify-between gap-4 hover:bg-card-soft/60 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl border border-app-border/80 flex items-center justify-center shrink-0"
                      style={{ background: theme.gradient || theme.color }}
                    >
                      {isSelected && (
                        <Check
                          className={theme.id === 'light' ? 'text-slate-900 stroke-[3]' : 'text-white stroke-[3]'}
                          size={18}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className={cn('text-sm font-semibold', isSelected ? 'text-[#FF6B00]' : 'text-text-main')}>
                        {theme.name}
                      </p>
                      <p className="text-xs text-text-muted mt-0.5">{theme.desc}</p>
                    </div>
                  </div>

                  <div
                    className={cn(
                      'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                      isSelected ? 'border-[#FF6B00] bg-[#FF6B00]' : 'border-app-border'
                    )}
                  >
                    {isSelected && <Check size={12} className="text-white stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>
        );

      case 'help_support':
        return (
          <HelpSupportSubMenu
            currentUser={currentUser}
            onOpenSupportModal={(initialView) => onOpenSupport?.(initialView)}
            onLoginClick={handleLogin}
          />
        );
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto">
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-8 lg:items-start">
        {/* LEFT COLUMN (Desktop) / ROOT SCREEN (Mobile): Instagram & Reddit Style Grouped Settings List */}
        <aside
          aria-label="Settings menu"
          className={cn(
            'space-y-5 text-left',
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          )}
        >
          {/* Page Header & Instant Search Bar */}
          <div className="space-y-3">
            <h2 className="text-2xl font-bold tracking-tight text-text-main px-1">
              Settings
            </h2>

            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
                className="w-full min-h-[44px] pl-10 pr-9 py-2.5 bg-card-bg border border-app-border rounded-xl text-sm text-text-main placeholder:text-text-muted/70 focus:border-[#FF6B00] outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-main hover:bg-card-soft transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Account Center Compact Row (only shown when not filtering) */}
          {!searchQuery.trim() && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => openDetailSection('account')}
                className={cn(
                  'w-full bg-card-bg border rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer',
                  activeDetail === 'account'
                    ? 'border-[#FF6B00]/50 lg:bg-card-soft/60'
                    : 'border-app-border hover:bg-card-soft/50'
                )}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-card-soft border border-app-border flex items-center justify-center overflow-hidden shrink-0">
                    {currentUser?.photoURL ? (
                      <img
                        src={currentUser.photoURL}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        alt="Profile Avatar"
                      />
                    ) : (
                      <User size={20} className="text-accent" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text-main truncate">
                      {currentUser?.displayName || profile?.name || 'Talky Bean Learner'}
                    </p>
                    <p className="text-xs text-text-muted truncate">
                      {currentUser?.email || 'Sign in to sync across devices'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-text-muted shrink-0" />
              </button>

              {/* Interactive Next-Month Payable Battery Charge Graphic (Connected to RevenueCat & Dodo Payments) */}
              <SubscriptionBatteryCard
                compact
                summary={referralSummary}
                subscription={subscription}
                loading={summaryLoading}
                isSignedIn={Boolean(currentUser)}
                onRefresh={() => void loadReferralSummary()}
                onOpenPaymentInfo={() => openDetailSection('payment_info')}
                onToast={triggerNotification}
                onRequireSignIn={() => void handleLogin()}
              />
            </div>
          )}

          {/* Grouped List Menu */}
          {filteredGroups.length === 0 ? (
            <div className="bg-card-bg border border-app-border rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-text-main">No matching settings</p>
              <p className="text-xs text-text-muted">Try searching for language, voice, theme, or referrals.</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-1 text-xs font-semibold text-[#FF6B00] hover:underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredGroups.map((group) => (
                <section key={group.id} aria-labelledby={`settings-group-${group.id}`}>
                  <h3
                    id={`settings-group-${group.id}`}
                    className="text-xs font-semibold text-text-muted px-1.5 mb-2"
                  >
                    {group.title}
                  </h3>

                  <div className="bg-card-bg border border-app-border rounded-2xl overflow-hidden divide-y divide-app-border/60">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActiveDesktop = Boolean(item.detailKey && activeDetail === item.detailKey);

                      if (item.kind === 'toggle') {
                        return (
                          <div
                            key={item.id}
                            className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <Icon size={19} className="text-text-muted shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-text-main truncate">{item.label}</p>
                                {item.subtitle && (
                                  <p className="text-xs text-text-muted truncate">{item.subtitle}</p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(item.toggleValue)}
                              aria-label={item.label}
                              onClick={item.onClick}
                              className={cn(
                                'w-11 h-6 rounded-full p-0.5 transition-colors duration-200 cursor-pointer flex items-center shrink-0',
                                item.toggleValue ? 'bg-[#FF6B00] justify-end' : 'bg-app-border justify-start'
                              )}
                            >
                              <motion.div
                                layout
                                transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                                className="w-5 h-5 rounded-full bg-white shadow-sm"
                              />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={item.onClick}
                          className={cn(
                            'w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-150 cursor-pointer',
                            isActiveDesktop
                              ? 'lg:bg-card-soft/90'
                              : 'hover:bg-card-soft/60 active:bg-card-soft'
                          )}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <Icon
                              size={19}
                              className={cn(
                                'shrink-0',
                                item.tone === 'danger'
                                  ? 'text-red-500'
                                  : item.tone === 'accent' || isActiveDesktop
                                  ? 'text-[#FF6B00]'
                                  : 'text-text-muted'
                              )}
                            />
                            <div className="min-w-0">
                              <p
                                className={cn(
                                  'text-sm font-medium truncate',
                                  item.tone === 'danger'
                                    ? 'text-red-500'
                                    : item.tone === 'accent'
                                    ? 'text-[#FF6B00]'
                                    : isActiveDesktop
                                    ? 'lg:text-text-main lg:font-semibold text-text-main'
                                    : 'text-text-main'
                                )}
                              >
                                {item.label}
                              </p>
                              {item.subtitle && (
                                <p className="text-xs text-text-muted truncate">{item.subtitle}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.trailingText && (
                              <span
                                className={cn(
                                  'text-xs font-semibold tabular-nums whitespace-nowrap',
                                  item.trailingAccent ? 'text-[#FF6B00]' : 'text-text-muted'
                                )}
                              >
                                {item.trailingText}
                              </span>
                            )}
                            <ChevronRight
                              size={16}
                              className={cn(
                                'shrink-0',
                                isActiveDesktop ? 'lg:text-[#FF6B00] text-text-muted' : 'text-text-muted/70'
                              )}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Quiet Footer */}
          <div className="pt-2 pb-4 px-1 text-center lg:text-left text-xs text-text-muted/70">
            Talky Bean · AI Language Practice
          </div>
        </aside>

        {/* RIGHT COLUMN (Desktop) / DRILL-DOWN SCREEN (Mobile): Active Setting Detail */}
        <section
          aria-label={activeMeta.title}
          className={cn(
            'min-w-0 space-y-5',
            mobileDetailOpen ? 'block' : 'hidden lg:block'
          )}
        >
          {/* Mobile Back Header + Desktop Section Title */}
          <div className="flex items-center gap-3 text-left">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-xl flex items-center gap-1 text-sm font-semibold text-text-main hover:bg-card-soft transition-colors cursor-pointer"
              aria-label="Back to Settings menu"
            >
              <ChevronLeft size={20} />
              <span>Settings</span>
            </button>

            <div className="hidden lg:block space-y-0.5">
              <h3 className="text-xl font-bold tracking-tight text-text-main">
                {activeMeta.title}
              </h3>
              <p className="text-xs text-text-muted">{activeMeta.subtitle}</p>
            </div>
          </div>

          <div className="lg:hidden text-left space-y-0.5 px-0.5">
            <h3 className="text-xl font-bold tracking-tight text-text-main">
              {activeMeta.title}
            </h3>
            <p className="text-xs text-text-muted">{activeMeta.subtitle}</p>
          </div>

          <motion.div
            key={activeDetail}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {renderDetailContent()}
          </motion.div>
        </section>
      </div>

      {/* Success Toast */}
      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-[#FF6B00] text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50 pointer-events-none"
          >
            <Check size={15} className="stroke-[2.5]" />
            <span className="text-xs font-semibold whitespace-nowrap">{successMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MANDATORY CONFIRMATION MODAL FOR CURRICULUM & STYLE CHANGES */}
      <AnimatePresence>
        {pendingSettingChange && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-[110] p-4 sm:p-6 text-left"
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              className="bg-card-bg border border-app-border p-6 sm:p-7 rounded-3xl shadow-2xl max-w-sm sm:max-w-md w-full space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-[#FF7A3D] shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main">
                    {pendingSettingChange.type === 'language' || pendingSettingChange.type === 'level'
                      ? 'Confirm Curriculum Change'
                      : pendingSettingChange.type === 'tone'
                      ? 'Confirm Tone Change'
                      : pendingSettingChange.type === 'speed'
                      ? 'Confirm Voice Speed Change'
                      : 'Confirm Response Delay Change'}
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    {pendingSettingChange.type === 'language'
                      ? 'Target Language Update'
                      : pendingSettingChange.type === 'level'
                      ? 'CEFR Proficiency Adjustment'
                      : pendingSettingChange.type === 'tone'
                      ? 'Conversation Tone Update'
                      : pendingSettingChange.type === 'speed'
                      ? 'Bean Speech Rate Adjustment'
                      : 'Auto-Mic Response Delay Adjustment'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-card-soft border border-app-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted font-medium">Current Setting:</span>
                  <span className="font-bold text-text-main">{pendingSettingChange.currentValue}</span>
                </div>
                <div className="flex items-center justify-center py-0.5 text-[#FF7A3D]">
                  <ChevronDown size={16} />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted font-medium">New Target:</span>
                  <span className="font-extrabold text-[#FF6B2B]">{pendingSettingChange.label}</span>
                </div>
              </div>

              <p className="text-xs text-text-muted leading-relaxed">
                {pendingSettingChange.type === 'language' && (
                  `Switching your study language will re-align all practice modules, conversation scenarios, and vocabulary drills to ${pendingSettingChange.label}. Are you sure you want to proceed?`
                )}
                {pendingSettingChange.type === 'level' && (
                  `Adjusting your proficiency to ${pendingSettingChange.label} will dynamically calibrate Bean's conversational vocabulary, sentence length, and feedback rigor.`
                )}
                {pendingSettingChange.type === 'tone' && (
                  `Switching your speaking style will re-tune Bean's conversational responses between formal standard and everyday casual idiom.`
                )}
                {pendingSettingChange.type === 'speed' && (
                  `Adjusting Bean's voice speed to ${pendingSettingChange.label} will alter how quickly conversational speech is spoken across all talking partners. Are you sure you want to proceed?`
                )}
                {pendingSettingChange.type === 'delay' && (
                  `Changing the response delay to ${pendingSettingChange.label} adjusts how long Bean pauses after speaking before opening your microphone. Are you sure you want to proceed?`
                )}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setTempSpeed(speed);
                    setTempDelay(autoMicOnDelay);
                    setPendingSettingChange(null);
                  }}
                  className="py-3 bg-card-soft border border-app-border rounded-xl text-xs font-bold text-text-main hover:bg-card-bg transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingSettingChange.type === 'language') {
                      onLanguageChange(pendingSettingChange.targetLangCode!, pendingSettingChange.targetLevelCode);
                      triggerNotification(`Target language set to ${pendingSettingChange.label}`);
                    } else if (pendingSettingChange.type === 'level') {
                      onLevelChange(pendingSettingChange.newValue);
                      triggerNotification(`Proficiency updated to ${pendingSettingChange.label}`);
                    } else if (pendingSettingChange.type === 'tone') {
                      onSpeakingStyleChange(pendingSettingChange.newValue);
                      triggerNotification(`Style set to ${pendingSettingChange.label}`);
                    } else if (pendingSettingChange.type === 'speed') {
                      onSpeedChange(pendingSettingChange.newValue);
                      setTempSpeed(pendingSettingChange.newValue);
                      triggerNotification(`Voice speed set to ${pendingSettingChange.label}`);
                    } else if (pendingSettingChange.type === 'delay') {
                      onAutoMicOnDelayChange(pendingSettingChange.newValue);
                      setTempDelay(pendingSettingChange.newValue);
                      triggerNotification(`Response delay set to ${pendingSettingChange.label}`);
                    }
                    setPendingSettingChange(null);
                  }}
                  className="py-3 bg-[#FF6B00] hover:bg-[#FF8533] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check size={14} className="stroke-[3]" />
                  <span>Yes, Confirm</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetConfirmModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-[100] p-6 text-left"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-card-bg border border-app-border p-6 rounded-3xl shadow-2xl max-w-sm w-full space-y-4"
            >
              <div className="flex items-center gap-3 text-red-500">
                <AlertTriangle size={24} />
                <h3 className="text-base font-bold text-text-main">Reset All Learning Data?</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                This will clear local speech metrics, cached words, and practice states. This action cannot be undone.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirmModal(false)}
                  className="py-2.5 bg-card-soft border border-app-border rounded-xl text-xs font-bold text-text-main hover:bg-card-bg transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onResetProgress) {
                      onResetProgress();
                    } else {
                      localStorage.clear();
                      window.location.reload();
                    }
                  }}
                  className="py-2.5 bg-red-500 text-white rounded-xl text-xs font-bold hover:bg-red-600 transition-all shadow-md cursor-pointer"
                >
                  Yes, Reset
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unsubscribe Modal */}
      <AnimatePresence>
        {showUnsubscribeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] p-6 text-left"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-card-bg border border-app-border p-6 rounded-3xl shadow-2xl max-w-md w-full space-y-4"
            >
              <div className="flex items-center gap-3 text-red-400">
                <AlertTriangle size={24} />
                <h3 className="text-base font-bold text-text-main">Cancel Pro Membership</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Are you sure you want to stop recurring membership? You will maintain full access until the end of your current period.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUnsubscribeModal(false)}
                  className="py-2.5 bg-card-soft border border-app-border rounded-xl text-xs font-bold text-text-main cursor-pointer"
                >
                  Keep Plan
                </button>
                <button
                  type="button"
                  disabled={unsubscribeLoading}
                  onClick={handleConfirmUnsubscribe}
                  className="py-2.5 bg-red-500 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {unsubscribeLoading ? <Loader2 size={13} className="animate-spin" /> : 'Confirm Cancel'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Concurrent Device Session Alert */}
      <AnimatePresence>
        {showConcurrentAlert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[100] p-6 text-left"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-card-bg border border-red-500/30 p-8 rounded-3xl shadow-2xl max-w-md w-full space-y-4"
            >
              <div className="flex items-center gap-3 text-red-500">
                <Smartphone size={24} />
                <h3 className="text-base font-bold text-text-main">Simultaneous Login Detected</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Your account was accessed from another device. To protect your data, only one device session is active at a time.
              </p>
              <button
                type="button"
                onClick={() => setShowConcurrentAlert(false)}
                className="w-full py-3 bg-red-500 text-white rounded-xl text-xs font-bold hover:bg-red-600 transition-all cursor-pointer"
              >
                Acknowledge & Sign In
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Permanent Account Deletion Modal (Apple Guideline 5.1.1(v) & Google Play Compliance) */}
      <AnimatePresence>
        {showDeleteAccountModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[100] p-6 text-left"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-card-bg border border-red-500/40 p-6 sm:p-8 rounded-3xl shadow-2xl max-w-md w-full space-y-5"
            >
              <div className="flex items-center gap-3 text-red-500">
                <AlertTriangle size={26} className="shrink-0 text-red-500" />
                <div>
                  <h3 className="text-base font-extrabold text-text-main">Permanently Delete Account?</h3>
                  <p className="text-[11px] text-text-muted">This action is irreversible and permanent</p>
                </div>
              </div>

              <p className="text-xs text-text-muted leading-relaxed">
                Deleting your account will permanently wipe your profile, saved words, speech telemetry, uploaded files, and cloud history.
              </p>

              {/* Statutory Subscription Notice Callout */}
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-[11px] text-amber-300 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-amber-400">
                  <span>Notice Regarding Store Subscriptions</span>
                </p>
                <p className="text-text-muted leading-relaxed">
                  Deleting your Talky Bean account <span className="font-semibold text-text-main">does not automatically cancel recurring subscriptions</span> billed through Google Play Store or Apple App Store.
                </p>
                <p className="text-[10px] text-text-muted leading-relaxed pt-1">
                  To prevent future charges, cancel your subscription in:
                  <br />• <strong>iOS:</strong> Settings &gt; Apple ID &gt; Subscriptions
                  <br />• <strong>Android:</strong> Play Store &gt; Profile &gt; Payments &amp; subscriptions
                </p>
              </div>

              {deleteError && (
                <div className="text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
                  {deleteError}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted">
                  Type <span className="text-red-500 font-mono">DELETE</span> to confirm:
                </label>
                <input
                  type="text"
                  placeholder="DELETE"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  disabled={isDeletingAccount}
                  className="w-full px-4 py-2.5 bg-input-bg border border-app-border rounded-xl text-xs font-mono font-bold text-text-main outline-none focus:border-red-500 transition-all uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => {
                    setShowDeleteAccountModal(false);
                    setDeleteConfirmText('');
                    setDeleteError('');
                  }}
                  className="py-2.5 bg-card-soft border border-app-border rounded-xl text-xs font-bold text-text-main hover:bg-card-bg transition-all cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || isDeletingAccount}
                  onClick={handleConfirmDeleteAccount}
                  className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isDeletingAccount ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    'Delete Everything'
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
