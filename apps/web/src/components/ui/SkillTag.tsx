import React from 'react';
import { twMerge } from 'tailwind-merge';

type SkillVariant = 'matched' | 'missing' | 'neutral';

interface SkillTagProps {
  name: string;
  variant?: SkillVariant;
  className?: string;
}

const variantClasses: Record<SkillVariant, string> = {
  matched: 'bg-green-100 text-green-800 border-green-200',
  missing: 'bg-red-100 text-red-800 border-red-200',
  neutral: 'bg-gray-100 text-gray-700 border-gray-200',
};

const variantIcons: Record<SkillVariant, string> = {
  matched: '✓',
  missing: '✗',
  neutral: '',
};

export const SkillTag: React.FC<SkillTagProps> = ({ name, variant = 'neutral', className }) => {
  const icon = variantIcons[variant];
  return (
    <span
      className={twMerge(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        variantClasses[variant],
        className
      )}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      {name}
    </span>
  );
};
