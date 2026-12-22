export type NavView = 'planner' | 'itinerary' | 'threads' | 'curriculum' | 'architecture';

interface HeaderProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  onNewTrip: () => void;
}

const NAV_ITEMS: Array<{ id: NavView; label: string }> = [
  { id: 'planner', label: 'Planner' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'threads', label: 'Threads' },
  { id: 'curriculum', label: 'Curriculum' },
  { id: 'architecture', label: 'Architecture' },
];

export function Header({ activeView, onNavigate, onNewTrip }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E2DC] bg-[#FAF9F7]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-6 lg:px-10">
        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="font-display text-xl font-semibold tracking-tight text-[#14181C] whitespace-nowrap shrink-0 transition-opacity hover:opacity-75"
        >
          TripMate
        </button>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'font-semibold text-[#14181C]'
                    : 'font-medium text-[#4A525A] hover:text-[#14181C]'
                }`}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#0F4C5C]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewTrip}
            className="rounded-lg bg-[#0F4C5C] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0B3A47]"
          >
            New Trip
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#E4E2DC]/80 px-6 py-2.5"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs whitespace-nowrap shrink-0 transition-colors ${
                isActive ? 'font-semibold text-[#0F4C5C]' : 'font-medium text-[#4A525A]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
