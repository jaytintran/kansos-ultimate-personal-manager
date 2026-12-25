import React, { useEffect, useState } from 'react';
import { Folder, MonitorPlay } from 'lucide-react';
import type { StreamItem } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import { AudioArtwork } from '../audio/AudioArtwork';

export interface QueueCoverItem {
  stream: StreamItem;
  matchedAudioTrack?: AudioTrackRecord | null;
}

interface QueueMosaicCoverProps {
  items: QueueCoverItem[];
  compact?: boolean;
  lowPowerMode?: boolean;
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
  const thumbUrl =
    stream.thumbnailUrl ||
    (stream.videoId ? `https://i.ytimg.com/vi/${stream.videoId}/hqdefault.jpg` : '');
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

export const QueueMosaicCover: React.FC<QueueMosaicCoverProps> = ({
  items,
  compact = false,
  lowPowerMode = false,
  className = '',
}) => {
  const tiles = items.slice(0, 4);
  const gapClass = compact ? 'gap-px' : 'gap-[1.5px]';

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

  if (tiles.length === 1) {
    return (
      <div className={`w-full h-full overflow-hidden bg-neutral-950 select-none ${className}`}>
        <MosaicTile
          item={tiles[0]}
          index={0}
          compact={compact}
          lowPowerMode={lowPowerMode}
        />
      </div>
    );
  }

  if (tiles.length === 2) {
    return (
      <div
        aria-hidden="true"
        className={`w-full h-full grid grid-cols-2 ${gapClass} overflow-hidden select-none ${className}`}
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {tiles.map((item, idx) => (
          <MosaicTile
            key={`${item.stream.id}-${idx}`}
            item={item}
            index={idx}
            compact={compact}
            lowPowerMode={lowPowerMode}
          />
        ))}
      </div>
    );
  }

  if (tiles.length === 3) {
    return (
      <div
        aria-hidden="true"
        className={`w-full h-full grid grid-cols-2 grid-rows-2 ${gapClass} overflow-hidden select-none ${className}`}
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

  return (
    <div
      aria-hidden="true"
      className={`w-full h-full grid grid-cols-2 grid-rows-2 ${gapClass} overflow-hidden select-none ${className}`}
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      {tiles.map((item, idx) => (
        <div key={`${item.stream.id}-${idx}`} className="min-h-0 min-w-0">
          <MosaicTile
            item={item}
            index={idx}
            compact={compact}
            lowPowerMode={lowPowerMode}
          />
        </div>
      ))}
    </div>
  );
};
