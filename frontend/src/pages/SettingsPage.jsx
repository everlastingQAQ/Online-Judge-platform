import { ProfileSettingsSections } from "../components/profile/ProfileSettingsSections";
import { PageHeader } from "../components/ui/PageHeader";

export function SettingsPage() {
  return (
    <div>
      <section className="panel p-8">
        <PageHeader
          eyebrow="Settings"
          title="账户设置"
          description="在这里维护主题、邮箱、密码和当前登录会话。"
        />
        <ProfileSettingsSections />
      </section>
    </div>
  );
}
