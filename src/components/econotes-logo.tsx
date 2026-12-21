type EcoNotesMarkProps = {
  size?: number;
};

export function EcoNotesMark({ size = 25 }: EcoNotesMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8 31.5 16 23l7 6 10-12 7 5"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 38h32"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".45"
      />
      <circle cx="33" cy="17" r="4" fill="var(--mint)" />
      <circle cx="33" cy="17" r="1.5" fill="var(--bg)" />
    </svg>
  );
}
