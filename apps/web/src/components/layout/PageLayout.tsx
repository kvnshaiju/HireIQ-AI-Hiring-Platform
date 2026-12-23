import React from 'react';
import { Sidebar } from './Sidebar';
import { EmailVerifyBanner } from '../ui/EmailVerifyBanner';

interface PageLayoutProps {
  children: React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
}

export const PageLayout: React.FC<PageLayoutProps> = ({ children, title, actions }) => {
  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <EmailVerifyBanner />
        {(title || actions) && (
          <header className="flex h-16 items-center justify-between border-b border-border bg-white px-6">
            {title && <h1 className="text-xl font-semibold text-gray-900">{title}</h1>}
            {actions && <div className="flex items-center gap-3">{actions}</div>}
          </header>
        )}
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
};
