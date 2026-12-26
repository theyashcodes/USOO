import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { localDay } from "../lib/relationship";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function formatMemoryDate(day: string | null | undefined) {
  if (!day) return "";
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function CustomDatePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (day: string) => void;
}) {
  const initial = value || localDay();
  const [iy, im] = initial.split("-").map(Number);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(iy || new Date().getFullYear());
  const [month, setMonth] = useState((im || new Date().getMonth() + 1) - 1);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function prevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  function pickDay(dayNum: number) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    onChange(iso);
    setOpen(false);
  }

  const todayIso = localDay();

  return (
    <div className="tl-datepicker" ref={containerRef}>
      <div className="tl-datepicker-row">
        <button
          type="button"
          className="tl-datepicker-trigger"
          aria-expanded={open}
          aria-label="Memory date"
          onClick={() => {
            if (!open && value) {
              const [vy, vm] = value.split("-").map(Number);
              if (vy && vm) {
                setYear(vy);
                setMonth(vm - 1);
              }
            }
            setOpen((v) => !v);
          }}
        >
          <Calendar size={16} />
          <span>{value ? formatMemoryDate(value) : "Choose a date (optional)"}</span>
        </button>
        {value && (
          <button
            type="button"
            className="tl-datepicker-clear"
            aria-label="Clear date"
            onClick={() => onChange("")}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && (
        <div
          className="tl-calendar-popover"
          role="dialog"
          aria-label="Choose memory date"
        >
          <div className="tl-calendar-head">
            <button
              type="button"
              className="tl-cal-nav"
              aria-label="Previous month"
              onClick={prevMonth}
            >
              <ChevronLeft size={16} />
            </button>
            <strong>
              {MONTHS[month]} {year}
            </strong>
            <button
              type="button"
              className="tl-cal-nav"
              aria-label="Next month"
              onClick={nextMonth}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="tl-calendar-weekdays">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="tl-calendar-grid">
            {cells.map((dayNum, index) => {
              if (!dayNum) return <span key={`empty-${index}`} />;
              const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
              const isSelected = value === iso;
              const isToday = todayIso === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  className={`tl-cal-day${isSelected ? " selected" : ""}${isToday ? " today" : ""}`}
                  onClick={() => pickDay(dayNum)}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
          <div className="tl-calendar-foot">
            <button
              type="button"
              className="plain"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
            >
              Today
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
