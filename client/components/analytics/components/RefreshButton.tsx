export function RefreshButton({ loading, onClick, className = '', title = 'Refresh' }: { loading: boolean; onClick: () => void; className?: string; title?: string }) {
  return (
    <button
      className={`transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-90 ${className}`}
      onClick={onClick}
      aria-label="Refresh"
      aria-busy={loading}
      title={title}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={loading ? 'ml-spin' : ''}
        aria-hidden
      >
        <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    </button>
  );
}
