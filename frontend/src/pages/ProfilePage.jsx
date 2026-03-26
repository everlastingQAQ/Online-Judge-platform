import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { AvatarBadge } from "../components/user/AvatarBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchMyProfile, fetchProfileByUsername } from "../services/profile";
import { formatDateTime, formatPercent } from "../utils/format";
import { formatRoleLabel } from "../utils/roles";

const weekdayLabels = ["Mon", "", "Wed", "", "Fri", "", ""];

function parseActivityDate(value) {
  return new Date(`${value}T00:00:00`);
}

function formatMonthLabel(value) {
  return `${value.getMonth() + 1}月`;
}

function getHeatLevel(count, maxCount) {
  if (!count || maxCount <= 0) {
    return "bg-[color:var(--theme-home-secondary-bg)]";
  }
  const ratio = count / maxCount;
  if (ratio >= 0.75) {
    return "bg-emerald-400";
  }
  if (ratio >= 0.5) {
    return "bg-emerald-500/85";
  }
  if (ratio >= 0.25) {
    return "bg-emerald-600/80";
  }
  return "bg-emerald-700/70";
}

function buildHeatmap(activityDays) {
  if (!activityDays?.length) {
    return { weeks: [], monthLabels: [], maxCount: 0 };
  }

  const countsByDate = new Map(activityDays.map((item) => [item.date, item.submission_count]));
  const start = parseActivityDate(activityDays[0].date);
  const end = parseActivityDate(activityDays[activityDays.length - 1].date);
  const startOffset = (start.getDay() + 6) % 7;
  const paddedStart = new Date(start);
  paddedStart.setDate(start.getDate() - startOffset);

  const endOffset = (7 - ((end.getDay() + 6) % 7) - 1 + 7) % 7;
  const paddedEnd = new Date(end);
  paddedEnd.setDate(end.getDate() + endOffset);

  const weeks = [];
  const monthLabels = [];
  const cursor = new Date(paddedStart);
  let columnIndex = 0;
  let maxCount = 0;
  let lastLabeledMonthKey = "";

  while (cursor <= paddedEnd) {
    const week = [];
    let label = "";
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const isoDate = cursor.toISOString().slice(0, 10);
      const count = countsByDate.get(isoDate) ?? 0;
      maxCount = Math.max(maxCount, count);
      const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;
      week.push({
        date: isoDate,
        count,
        inRange: isoDate >= activityDays[0].date && isoDate <= activityDays[activityDays.length - 1].date,
      });
      if (!label && cursor.getDate() <= 7 && monthKey !== lastLabeledMonthKey) {
        label = formatMonthLabel(cursor);
        lastLabeledMonthKey = monthKey;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
    monthLabels.push({ columnIndex, label });
    columnIndex += 1;
  }

  return { weeks, monthLabels, maxCount };
}

function ActivityHeatmap({ profile, showMySubmissions = true }) {
  const { weeks, monthLabels, maxCount } = useMemo(() => buildHeatmap(profile.activity_days), [profile.activity_days]);
  const activityStats = [
    { label: "总过题数", value: profile.summary.solved_problem_count, hint: "累计通过题目" },
    { label: "近一年提交", value: profile.activity_summary.submissions_last_year, hint: "最近 365 天提交次数" },
    { label: "活跃天数", value: profile.activity_summary.active_days_last_year, hint: "最近 365 天有提交的天数" },
    { label: "最长连续", value: `${profile.activity_summary.max_streak_days} 天`, hint: "最长连续活跃天数" },
  ];

  return (
    <div className="panel p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Activity</div>
          <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">提交活跃图</h2>
        </div>
        {showMySubmissions ? (
          <Link
            className="inline-flex h-10 items-center justify-center rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 text-sm text-[color:var(--theme-text)] transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]"
            to="/submissions?scope=mine"
            title="只看我的提交"
          >
            我的提交
          </Link>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[980px]">
          <div className="mb-3 grid grid-cols-[48px_minmax(0,1fr)] gap-3">
            <span />
            <div
              className="grid gap-[2px] text-[11px] text-[color:var(--theme-text-muted)]"
              style={{ gridTemplateColumns: `repeat(${Math.max(weeks.length, 1)}, minmax(0, 1fr))` }}
            >
              {monthLabels.map((item) => (
                <span
                  key={`${item.columnIndex}-${item.label || "empty"}`}
                  className="min-w-0 text-left"
                >
                  {item.label || ""}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-3">
            <div className="grid grid-rows-7 gap-px text-[11px] text-[color:var(--theme-text-muted)]">
              {weekdayLabels.map((label, index) => (
                <span key={`${label || "blank"}-${index}`} className="flex h-[13px] items-center">
                  {label}
                </span>
              ))}
            </div>

            <div
              className="grid gap-[2px]"
              style={{ gridTemplateColumns: `repeat(${Math.max(weeks.length, 1)}, minmax(0, 1fr))` }}
            >
              {weeks.map((week, weekIndex) => (
                <div key={`week-${weekIndex}`} className="grid grid-rows-7 gap-[2px]">
                  {week.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date} · ${day.count} 次提交`}
                      className={[
                        "aspect-square w-full rounded-[3px] border border-[color:var(--theme-panel-border)]",
                        day.inRange ? getHeatLevel(day.count, maxCount) : "bg-transparent",
                      ].join(" ")}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {activityStats.map((item) => (
          <div key={item.label} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-5 py-3.5">
            <div className="text-2xl font-semibold text-[color:var(--theme-title)]">{item.value}</div>
            <div className="mt-1 text-sm text-[color:var(--theme-text)]">{item.label}</div>
            <div className="mt-0.5 text-[11px] text-[color:var(--theme-text-muted)]">{item.hint}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { username } = useParams();
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const isPublicProfile = Boolean(username);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const data = username ? await fetchProfileByUsername(username) : await fetchMyProfile();
        if (!cancelled) {
          setProfile(data);
          setError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [username]);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">个人主页加载中...</div>;
  }

  if (error) {
    return <EmptyState title="个人主页加载失败" description={error} />;
  }

  if (!profile) {
    return <EmptyState title="个人主页暂无数据" description="当前没有可展示的用户资料。" />;
  }

  const stats = [
    { label: "已通过题目", value: profile.summary.solved_problem_count },
    { label: "AC 提交", value: profile.summary.accepted_submission_count },
    { label: "总提交数", value: profile.summary.total_submission_count },
    { label: "通过率", value: formatPercent(profile.summary.acceptance_rate) },
  ];

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Profile"
          title={isPublicProfile ? `${profile.user.username} 的主页` : "个人主页"}
          description={isPublicProfile ? "" : "这里聚合当前用户的基本资料、提交统计与年度活跃热图。"}
        />

        <div className="grid gap-6">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
            <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
              <div className="text-xs uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">账号信息</div>

              <div className="mt-3 flex items-start gap-5">
                <div className="shrink-0">
                  <AvatarBadge avatarKey={profile.user.avatar_key} username={profile.user.username} size={88} className="rounded-3xl" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-3xl font-semibold text-[color:var(--theme-title)]">{profile.user.username}</div>
                  {!isPublicProfile ? <div className="mt-2 text-sm text-[color:var(--theme-text)]">{profile.user.email}</div> : null}
                  <div className="mt-4 grid gap-2 text-sm text-[color:var(--theme-text-muted)]">
                    <div>身份：{formatRoleLabel(profile.user.role, profile.user.is_super_admin)}</div>
                    <div>状态：{profile.user.is_active ? "启用" : "停用"}</div>
                    <div>注册时间：{formatDateTime(profile.user.created_at)}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5">
              <div className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">统计</div>
              <div className="grid grid-cols-2 gap-3">
                {stats.map((item) => (
                  <div key={item.label} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-5 py-3.5">
                    <div className="text-xs uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">{item.label}</div>
                    <div className="mt-1.5 text-3xl font-semibold text-[color:var(--theme-title)]">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <ActivityHeatmap profile={profile} showMySubmissions={!isPublicProfile} />
    </div>
  );
}
