import React, { useEffect, useState } from 'react';
import { Folder, MonitorPlay } from 'lucide-react';
import type { StreamItem } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import type { QueueCoverLimit } from '../../utils/streamerLocalLayout';
import { AudioArtwork } from '../audio/AudioArtwork';
import { useCachedStreamThumb } from '../../utils/streamThumbCache';

export interface QueueCoverItem {
  stream: StreamItem;
  matchedAudioTrack?: AudioTrackRecord | null;
}

interface QueueMosaicCoverProps {
  items: QueueCoverItem[];
  maxCovers?: QueueCoverLimit;
  compact?: boolean;
  lowPowerMode?: boolean;
  isPlaying?: boolean;
  activeItem?: QueueCoverItem | null;
  activeIndex?: number;
  totalCount?: number;
  className?: string;
}

const MosaicTile: React.FC<{
  item: QueueCoverItem;
  index: number;
  compact: boolean;
  lowPowerMode: boolean;
}> = ({ item, index, compact, lowPowerMode }) => {
  const { stream, matchedAudioTrack } = item;
  const isAudio = isAudioStreamItem(stream);
  const thumbUrl = useCachedStreamThumb(isAudio ? null : stream);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumbUrl]);

  if (isAudio) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-neutral-900">
        <AudioArtwork
          title={stream.customLabel || stream.title}
          artist={matchedAudioTrack?.artist || stream.channel || 'Local Audio'}
          format={matchedAudioTrack?.format || stream.audioFormat || 'mp3'}
          coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
          paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? index}
          coverStyle={matchedAudioTrack?.coverStyle}
          size="sm"
          aspect="video"
          lowPowerMode={lowPowerMode}
          className="w-full h-full !aspect-auto !rounded-none !border-0"
        />
      </div>
    );
  }

  if (thumbUrl && !imgFailed) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-neutral-900">
        <img
          src={thumbUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover select-none pointer-events-none"
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full flex items-center justify-center"
      style={{
        backgroundColor: 'var(--bg-surface-subtle)',
        color: 'var(--text-muted)',
      }}
    >
      <MonitorPlay className={compact ? 'w-3 h-3 opacity-60' : 'w-4 h-4 opacity-60'} />
    </div>
  );
};

function computeMosaicGrid(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  if (count <= 12) return { cols: 4, rows: 3 };
  if (count <= 16) return { cols: 4, rows: 4 };
  // Bias slightly wider to match 16:9 Folder Card aspect ratio
  const cols = Math.ceil(Math.sqrt(count * 1.35));
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}

export const QueueMosaicCover: React.FC<QueueMosaicCoverProps> = ({
  items,
  maxCovers = 4,
  compact = false,
  lowPowerMode = false,
  isPlaying = false,
  activeItem = null,
  activeIndex = 0,
  totalCount,
  className = '',
}) => {
  const tiles = maxCovers === 'auto' ? items : items.slice(0, maxCovers);
  const gapClass = compact || tiles.length > 9 ? 'gap-px' : 'gap-[1.5px]';
  const showActiveOverlay = Boolean(
    isPlaying && activeItem && !compact && (totalCount ?? items.length) > 1,
  );

  if (tiles.length === 0) {
    return (
      <div
        aria-hidden="true"
        className={`w-full h-full flex items-center justify-center select-none ${className}`}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--accent) 10%, var(--bg-surface-subtle))',
          color: 'var(--accent)',
        }}
      >
        <Folder className={compact ? 'w-4 h-4 opacity-75' : 'w-8 h-8 opacity-75'} />
      </div>
    );
  }

  const renderMosaicContent = () => {
    if (tiles.length === 1) {
      return (
        <div className="w-full h-full overflow-hidden bg-neutral-950">
          <MosaicTile
            item={tiles[0]}
            index={0}
            compact={compact}
            lowPowerMode={lowPowerMode}
          />
        </div>
      );
    }

    if (tiles.length === 3) {
      return (
        <div
          className={`w-full h-full grid grid-cols-2 grid-rows-2 ${gapClass} overflow-hidden`}
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="row-span-2 min-h-0 min-w-0">
            <MosaicTile
              item={tiles[0]}
              index={0}
              compact={compact}
              lowPowerMode={lowPowerMode}
            />
          </div>
          <div className="min-h-0 min-w-0">
            <MosaicTile
              item={tiles[1]}
              index={1}
              compact={compact}
              lowPowerMode={lowPowerMode}
            />
          </div>
          <div className="min-h-0 min-w-0">
            <MosaicTile
              item={tiles[2]}
              index={2}
              compact={compact}
              lowPowerMode={lowPowerMode}
            />
          </div>
        </div>
      );
    }

    const { cols, rows } = computeMosaicGrid(tiles.length);

    return (
      <div
        className={`w-full h-full grid ${gapClass} overflow-hidden`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
      >
        {tiles.map((item, idx) => (
          <div key={`${item.stream.id}-${idx}`} className="min-h-0 min-w-0">
            <MosaicTile
              item={item}
              index={idx}
              compact={compact || tiles.length > 6}
              lowPowerMode={lowPowerMode}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      aria-hidden="true"
      className={`relative w-full h-full overflow-hidden bg-neutral-950 select-none ${className}`}
    >
      <div
        className={`w-full h-full transition-[filter,transform] duration-200 ${
          showActiveOverlay ? 'blur-[3px] brightness-[0.62] scale-[1.06]' : ''
        }`}
      >
        {renderMosaicContent()}
      </div>

      {showActiveOverlay && activeItem && (
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center p-3">
          <div className="w-[54%] max-h-[82%] aspect-video rounded-lg overflow-hidden bg-neutral-900">
            <MosaicTile
              item={activeItem}
              index={activeIndex}
              compact={false}
              lowPowerMode={lowPowerMode}
            />
          </div>
        </div>
      )}
    </div>
  );
};
