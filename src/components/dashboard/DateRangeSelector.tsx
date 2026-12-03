import { useState } from 'react';
import { format } from 'date-fns';
import type { DateRange as DayPickerRange } from 'react-day-picker';
import { CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { DateRange } from '@/types/baby-log';

interface DateRangeSelectorProps {
  dateRange: DateRange;
  presetOptions: { value: DateRange['preset']; label: string }[];
  onPresetChange: (preset: DateRange['preset']) => void;
  onCustomRangeChange: (startDate: Date, endDate: Date) => void;
}

export function DateRangeSelector({
  dateRange,
  presetOptions,
  onPresetChange,
  onCustomRangeChange,
}: DateRangeSelectorProps) {
  const [open, setOpen] = useState(false);
  // Draft selection while the picker is open. The first click always starts a new
  // range (sets the start date); the second click sets the end date and applies it.
  const [draft, setDraft] = useState<DayPickerRange | undefined>();

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setDraft({ from: dateRange.startDate, to: dateRange.endDate });
    }
  };

  const handleDayClick = (day: Date) => {
    const isPickingStart = !draft?.from || draft.to !== undefined;
    if (isPickingStart) {
      setDraft({ from: day, to: undefined });
      return;
    }

    const start = draft.from! <= day ? draft.from! : day;
    const end = draft.from! <= day ? day : draft.from!;
    setDraft({ from: start, to: end });
    onCustomRangeChange(start, end);
    setOpen(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {presetOptions.map((option) => (
        <Button
          key={option.value}
          variant={dateRange.preset === option.value ? 'default' : 'outline'}
          size="sm"
          onClick={() => onPresetChange(option.value)}
          className="rounded-md"
        >
          {option.label}
        </Button>
      ))}
      
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            variant={dateRange.preset === 'custom' ? 'default' : 'outline'}
            size="sm"
            className={cn('rounded-md gap-2', dateRange.preset === 'custom' && 'pl-3')}
          >
            <CalendarIcon className="h-4 w-4" />
            {dateRange.preset === 'custom' ? (
              <span>
                {format(dateRange.startDate, 'MMM d')} - {format(dateRange.endDate, 'MMM d')}
              </span>
            ) : (
              'Custom'
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            selected={draft}
            defaultMonth={draft?.from ?? dateRange.startDate}
            onSelect={(_range, selectedDay) => handleDayClick(selectedDay)}
            numberOfMonths={2}
            className="p-3 pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
