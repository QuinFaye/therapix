// Small line icons (Lucide shapes) drawn as inline SVG.
type P = { size?: number; color?: string; stroke?: number };

const make = (paths: React.ReactNode, filled = false) =>
  ({ size = 22, color = 'currentColor', stroke = 2 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24"
      fill={filled ? color : 'none'} stroke={filled ? 'none' : color}
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {paths}
    </svg>
  );

export const Plus = make(<><path d="M5 12h14" /><path d="M12 5v14" /></>);
export const Close = make(<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>);
export const Back = make(<path d="m15 18-6-6 6-6" />);
export const More = make(<><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>);
export const Search = make(<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>);
export const Mic = make(<><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" /></>);
export const Pen = make(<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />);
export const Check = make(<path d="M20 6 9 17l-5-5" />);
export const PauseLine = make(<><path d="M9 5v14" /><path d="M15 5v14" /></>);
export const Retry = make(<><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></>);
export const EyeOff = make(<><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" /><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /><path d="m2 2 20 20" /></>);
export const Eye = make(<><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></>);
export const Download = make(<><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>);
export const Upload = make(<><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M4 20h16" /></>);
export const Trash = make(<><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></>);
export const Play = make(<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />, true);
export const Pause = make(<><rect x="6" y="4" width="4" height="16" rx="1.5" /><rect x="14" y="4" width="4" height="16" rx="1.5" /></>, true);
