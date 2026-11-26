import React from 'react';
import { Info } from 'lucide-react';

/** BR-LOV-02: mọi kết quả Tarot và Thần số học ghi rõ "Chỉ mang tính giải trí". */
export const ENTERTAINMENT_TEXT = 'Chỉ mang tính giải trí';

interface EntertainmentNoticeProps {
  theme?: 'rose' | 'amber' | 'neutral';
  className?: string;
}

export const EntertainmentNotice: React.FC<EntertainmentNoticeProps> = ({
  theme = 'neutral',
  className = ''
}) => {
  const getThemeClasses = () => {
    if (theme === 'rose') {
      return 'border-[#DEC0CD] dark:border-[#4A2E38] bg-[#FFF5F7] dark:bg-[#2B1A20] text-[#9E2A3B] dark:text-[#F5D0D9]';
    }
    if (theme === 'amber') {
      return 'border-[#E8C7A2] dark:border-[#473224] bg-[#FFF4E6] dark:bg-[#291D15] text-[#9A4D16] dark:text-[#D9A467]';
    }
    return 'border-[#E8C9C4] dark:border-[#4A3436] bg-[#FDF3F1] dark:bg-[#2A1F21] text-[#7D2529] dark:text-[#F0C2BA]';
  };

  return (
    <p
      role="note"
      data-testid="entertainment-notice"
      className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${getThemeClasses()} ${className}`}
    >
      <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{ENTERTAINMENT_TEXT}: không thay cho lời khuyên chuyên môn hay quyết định của hai bạn.</span>
    </p>
  );
};
