import React, { useMemo } from 'react';
import { BarChart3, Clock, Headphones, Radio, Tv } from 'lucide-react';
import type { StreamItem } from '../../types';
import { StreamHistoryView } from './StreamHistoryView';

interface StreamVaultHistoryPanelProps {
  streams: StreamItem[];
  onPlayStream: (streamId: string) => void;
  onEditStream: (stream: StreamItem) => void;
  onRemoveFromHistory: (streamId: string) => void;
  onClearAllHistory: () => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
}

function formatTotalDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return '—';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.round((totalSeconds % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export const StreamVaultHistoryPanel: React.FC<StreamVaultHistoryPanelProps> = ({
  streams,
  onPlayStream,
  onEditStream,
  onRemoveFromHistory,
  onClearAllHistory,
  onNotify,
}) => {
  const insights = useMemo(() => {
    let totalListens = 0;
    let playedStreams = 0;
    let totalSeconds = 0;
    const byChannel = new Map<string, number>();
    const byTopic = new Map<string, number>();

    for (const s of streams) {
      const listens = Math.max(0, s.listenCount ?? 0);
      if (listens > 0 || s.lastListenedAt) {
        playedStreams += 1;
      }
      if (listens > 0) {
        totalListens += listens;
        if (s.durationSeconds && s.durationSeconds > 0) {
          totalSeconds += s.durationSeconds * listens;
        }
        const ch = s.channel.trim() || 'Unknown Channel';
        byChannel.set(ch, (byChannel.get(ch) ?? 0) + listens);
        const top = s.category.trim() || 'Uncategorized';
        byTopic.set(top, (byTopic.get(top) ?? 0) + listens);
      }
    }

    const topChannels = Array.from(byChannel.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);
    const topTopics = Array.from(byTopic.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);

    return {
      totalListens,
      playedStreams,
      totalSeconds,
      topChannel: topChannels[0]?.[0] ?? '—',
      topChannels,
      topTopics,
      maxChannelListens: topChannels[0]?.[1] ?? 1,
      maxTopicListens: topTopics[0]?.[1] ?? 1,
    };
  }, [streams]);

  return (
    <div className="space-y-4">
      {/* Compact Insights Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="rounded-xl border px-3 py-2.5 space-y-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Total Listens</span>
          </div>
          <div className="font-display text-lg font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {insights.totalListens}
          </div>
        </div>

        <div
          className="rounded-xl border px-3 py-2.5 space-y-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Radio className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Played Streams</span>
          </div>
          <div className="font-display text-lg font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {insights.playedStreams}
          </div>
        </div>

        <div
          className="rounded-xl border px-3 py-2.5 space-y-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Est. Listen Time</span>
          </div>
          <div className="font-display text-lg font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatTotalDuration(insights.totalSeconds)}
          </div>
        </div>

        <div
          className="rounded-xl border px-3 py-2.5 space-y-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Tv className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Top Channel</span>
          </div>
          <div className="font-display text-sm font-bold truncate pt-0.5" style={{ color: 'var(--text-primary)' }}>
            {insights.topChannel}
          </div>
        </div>
      </div>

      {/* Top Breakdowns */}
      {(insights.topChannels.length > 0 || insights.topTopics.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {insights.topChannels.length > 0 && (
            <div
              className="rounded-xl border p-3 space-y-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                <BarChart3 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Top Channels by Listens</span>
              </div>
              <div className="space-y-1.5">
                {insights.topChannels.map(([chName, count]) => (
                  <div key={chName} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {chName}
                      </span>
                      <span className="font-mono tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {count}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(6, Math.round((count / insights.maxChannelListens) * 100))}%`,
                          backgroundColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {insights.topTopics.length > 0 && (
            <div
              className="rounded-xl border p-3 space-y-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                <BarChart3 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Top Topics by Listens</span>
              </div>
              <div className="space-y-1.5">
                {insights.topTopics.map(([topicName, count]) => (
                  <div key={topicName} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {topicName}
                      </span>
                      <span className="font-mono tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {count}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(6, Math.round((count / insights.maxTopicListens) * 100))}%`,
                          backgroundColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Existing Timeline */}
      <div
        className="rounded-xl border overflow-hidden min-h-[380px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <StreamHistoryView
          streams={streams}
          onPlayStream={onPlayStream}
          onEditStream={onEditStream}
          onRemoveFromHistory={onRemoveFromHistory}
          onClearAllHistory={onClearAllHistory}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
};
