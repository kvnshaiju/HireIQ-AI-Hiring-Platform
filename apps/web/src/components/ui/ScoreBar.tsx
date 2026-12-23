import React from 'react';
import { twMerge } from 'tailwind-merge';

interface ScoreBarProps {
  label: string;
  score: number; // 0 to 1
  showPercent?: boolean;
  className?: string;
}

function getScoreColor(score: number): string {
  if (score >= 0.75) return 'bg-green-500';
  if (score >= 0.5) return 'bg-amber-500';
  return 'bg-red-500';
}

export const ScoreBar: React.FC<ScoreBarProps> = ({
  label,
  score,
  showPercent = true,
  className,
}) => {
  const pct = Math.round(score * 100);
  const colorClass = getScoreColor(score);

  return (
    <div className={twMerge('flex flex-col gap-1', className)}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-gray-700">{label}</span>
        {showPercent && (
          <span
            className={twMerge(
              'font-semibold',
              score >= 0.75 ? 'text-green-700' : score >= 0.5 ? 'text-amber-700' : 'text-red-700'
            )}
          >
            {pct}%
          </span>
        )}
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={twMerge('h-full rounded-full transition-all duration-500', colorClass)}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${label}: ${pct}%`}
        />
      </div>
    </div>
  );
};
