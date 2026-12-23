import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuthStore } from '../../stores/authStore';

export const SettingsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [weights, setWeights] = useState({
    skill_match: 35,
    experience: 25,
    education: 20,
    achievement: 20,
  });

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  const setWeight = (key: keyof typeof weights) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setWeights((prev) => ({ ...prev, [key]: parseInt(e.target.value) || 0 }));
  };

  return (
    <PageLayout title="Settings">
      <Tabs.Root defaultValue="organization">
        <Tabs.List className="mb-6 flex gap-1 rounded-xl bg-gray-100 p-1 w-fit">
          {['organization', 'scoring', 'notifications', 'integrations'].map((tab) => (
            <Tabs.Trigger
              key={tab}
              value={tab}
              className="rounded-lg px-4 py-2 text-sm font-medium capitalize text-gray-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-gray-900 data-[state=active]:shadow-sm"
            >
              {tab}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Organization */}
        <Tabs.Content value="organization">
          <Card>
            <CardContent className="space-y-4 py-6">
              <h2 className="font-semibold text-gray-900">Organization Settings</h2>
              <Input label="Organization Name" defaultValue={user?.org?.name ?? ''} />
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Plan</label>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-700">
                    {user?.org?.plan ?? 'starter'}
                  </span>
                  <Button variant="secondary" size="sm">Upgrade</Button>
                </div>
              </div>
              <Button>Save Changes</Button>
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Scoring Weights */}
        <Tabs.Content value="scoring">
          <Card>
            <CardContent className="space-y-6 py-6">
              <div>
                <h2 className="font-semibold text-gray-900">AI Scoring Weights</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Adjust how much each dimension contributes to the overall match score. Total must equal 100%.
                </p>
              </div>

              <div className="space-y-4">
                {Object.entries(weights).map(([key, value]) => (
                  <div key={key}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-sm font-medium text-gray-700 capitalize">
                        {key.replace('_', ' ')}
                      </label>
                      <span className="text-sm font-semibold text-gray-900">{value}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={value}
                      onChange={setWeight(key as keyof typeof weights)}
                      className="w-full accent-brand-500"
                    />
                  </div>
                ))}
              </div>

              <div className={`rounded-lg p-3 text-sm ${totalWeight === 100 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                Total: {totalWeight}% {totalWeight !== 100 && '— must equal 100%'}
              </div>

              <Button disabled={totalWeight !== 100}>Save Weights</Button>
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Notifications */}
        <Tabs.Content value="notifications">
          <Card>
            <CardContent className="space-y-4 py-6">
              <h2 className="font-semibold text-gray-900">Notification Preferences</h2>
              {[
                { label: 'New application received', key: 'new_application' },
                { label: 'Candidate shortlisted by AI', key: 'shortlisted' },
                { label: 'Interview completed', key: 'interview_done' },
                { label: 'Bias alert detected', key: 'bias_alert' },
                { label: 'Weekly hiring report', key: 'weekly_report' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">{item.label}</span>
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input type="checkbox" defaultChecked className="peer sr-only" />
                    <div className="peer h-6 w-11 rounded-full bg-gray-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-brand-500 peer-checked:after:translate-x-full" />
                  </label>
                </div>
              ))}
              <Button>Save Preferences</Button>
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Integrations */}
        <Tabs.Content value="integrations">
          <div className="grid grid-cols-2 gap-4">
            {[
              { name: 'Greenhouse ATS', desc: 'Sync jobs and candidates', icon: '🌱', connected: false },
              { name: 'Google Calendar', desc: 'Schedule interviews automatically', icon: '📅', connected: false },
              { name: 'Slack', desc: 'Get hiring notifications in Slack', icon: '💬', connected: false },
              { name: 'LinkedIn', desc: 'Post jobs to LinkedIn', icon: '💼', connected: false },
            ].map((integration) => (
              <Card key={integration.name}>
                <CardContent className="py-4">
                  <div className="flex items-start gap-3">
                    <span className="text-2xl">{integration.icon}</span>
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900">{integration.name}</h3>
                      <p className="text-sm text-gray-500">{integration.desc}</p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" className="mt-3 w-full">
                    {integration.connected ? 'Disconnect' : 'Connect'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </PageLayout>
  );
};
