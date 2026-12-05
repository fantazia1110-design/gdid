'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { AppProvider, useApp } from '../components/AppContext';
import { LoginScreen } from '../components/LoginScreen';
import { AppShell } from '../components/AppShell';
import { ImageLightbox, ToastContainer } from '../components/ui';
import { DashboardView } from '../components/modules/DashboardView';
import { FormulationsView } from '../components/modules/FormulationsView';
import { CostingView } from '../components/modules/CostingView';
import { InventoryView } from '../components/modules/InventoryView';
import { ManufacturingView } from '../components/modules/ManufacturingView';
import { QcView } from '../components/modules/QcView';
import { PurchasingView } from '../components/modules/PurchasingView';
import { SalesView } from '../components/modules/SalesView';
import { PosView } from '../components/modules/PosView';
import { PartnersView } from '../components/modules/PartnersView';
import { AccountingView } from '../components/modules/AccountingView';
import { ReportsView } from '../components/modules/ReportsView';
import { CoursesView } from '../components/modules/CoursesView';
import { ControlPlaneView } from '../components/modules/ControlPlaneView';
import { SyncCenterView } from '../components/modules/SyncCenterView';
import { UpdateCenterView } from '../components/modules/UpdateCenterView';
import { SettingsView } from '../components/modules/SettingsView';

function BravoWorkspace() {
  const { user, authLoading, activeSection } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bravo-ambient flex flex-col items-center justify-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300 animate-pulse">
          <Sparkles className="h-7 w-7" />
        </div>
        <div className="text-sm font-extrabold tracking-wide">BRAVO ERP 2027</div>
        <div className="text-xs opacity-65">جاري تهيئة الجلسة والتحقق من الترخيص...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'formulations':
        return <FormulationsView />;
      case 'costing':
        return <CostingView />;
      case 'inventory':
        return <InventoryView />;
      case 'manufacturing':
        return <ManufacturingView />;
      case 'qc':
        return <QcView />;
      case 'purchasing':
        return <PurchasingView />;
      case 'sales':
        return <SalesView />;
      case 'pos':
        return <PosView />;
      case 'partners':
        return <PartnersView />;
      case 'accounting':
        return <AccountingView />;
      case 'reports':
        return <ReportsView />;
      case 'courses':
        return <CoursesView />;
      case 'control_plane':
        return user.isSuperAdmin ? <ControlPlaneView /> : <DashboardView />;
      case 'sync_center':
        return <SyncCenterView />;
      case 'update_center':
        return user.isSuperAdmin ? <UpdateCenterView /> : <DashboardView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <AppShell>{renderSection()}</AppShell>
      <ToastContainer />
      <ImageLightbox />
    </>
  );
}

export default function HomePage() {
  return (
    <AppProvider>
      <BravoWorkspace />
    </AppProvider>
  );
}
