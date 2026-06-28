"use client";

import * as React from "react";
import { type DateRange } from "react-day-picker";
import { parse, format, subDays } from "date-fns";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DateRangeFilterProps {
  value: DateRange | undefined;
  onChange: (r: DateRange | undefined) => void;
  bounds: { min: string; max: string };
}

const PRESETS = [
  { label: "7D", days: 7 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
] as const;

export function DateRangeFilter({ value, onChange, bounds }: DateRangeFilterProps) {
  const [open, setOpen] = React.useState(false);

  const maxDate = parse(bounds.max, "yyyy-MM-dd", new Date());
  const minDate = parse(bounds.min, "yyyy-MM-dd", new Date());

  const clampFrom = (d: Date): Date => (d < minDate ? minDate : d);

  const handlePreset = (days: number | null) => {
    if (days === null) {
      onChange({ from: minDate, to: maxDate });
    } else {
      onChange({ from: clampFrom(subDays(maxDate, days - 1)), to: maxDate });
    }
    setOpen(false);
  };

  const label =
    value?.from && value?.to
      ? `${format(value.from, "d MMM")} – ${format(value.to, "d MMM")}`
      : "All time";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="gap-2" />}>
        <CalendarIcon className="size-4" />
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 gap-0" align="end">
        <div className="flex gap-1 border-b border-border p-2">
          {PRESETS.map(({ label: presetLabel, days }) => (
            <Button
              key={presetLabel}
              variant="ghost"
              size="sm"
              onClick={() => handlePreset(days)}
            >
              {presetLabel}
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => handlePreset(null)}>
            All
          </Button>
        </div>
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={value}
          onSelect={onChange}
          defaultMonth={value?.from}
        />
      </PopoverContent>
    </Popover>
  );
}
