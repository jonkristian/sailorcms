<script lang="ts">
  import { Calendar } from 'sailorcms/components/ui/calendar/index.js';
  import * as Popover from 'sailorcms/components/ui/popover/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Calendar as CalendarIcon, X } from '@lucide/svelte';
  import {
    CalendarDate,
    type DateValue,
    parseDate,
    getLocalTimeZone
  } from '@internationalized/date';
  import { formatTableDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';

  const {
    value,
    placeholder = m.date_field_placeholder(),
    required = false,
    onChange,
    id,
    describedBy
  }: {
    value: string | null | undefined;
    placeholder?: string;
    required?: boolean;
    onChange: (value: string | null) => void;
    id?: string;
    describedBy?: string;
  } = $props();

  let open = $state(false);

  function toDateValue(v: string | null | undefined): DateValue | undefined {
    if (!v) return undefined;
    try {
      // Accept ISO (YYYY-MM-DD) directly; tolerate timestamps
      const iso = v.length > 10 ? new Date(v).toISOString().slice(0, 10) : v;
      return parseDate(iso);
    } catch {
      return undefined;
    }
  }

  const calendarValue = $derived(toDateValue(value));

  const displayLabel = $derived.by(() => {
    const dv = calendarValue;
    if (!dv) return placeholder;
    return formatTableDate(dv.toDate(getLocalTimeZone()), getUserLocale());
  });

  function handleChange(next: DateValue | undefined) {
    if (!next) {
      onChange(null);
      return;
    }
    const d = next as CalendarDate;
    const iso = `${d.year.toString().padStart(4, '0')}-${d.month
      .toString()
      .padStart(2, '0')}-${d.day.toString().padStart(2, '0')}`;
    onChange(iso);
    open = false;
  }

  function clear() {
    onChange(null);
  }
</script>

<Popover.Root bind:open>
  <!-- The clear button sits beside the trigger, not in it: a button can't hold one -->
  <div class="relative">
    <Popover.Trigger
      {id}
      aria-describedby={describedBy}
      class="border-input bg-input-bg placeholder:text-muted-foreground hover:bg-input-bg/80 focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 {calendarValue
        ? 'pr-9'
        : ''}"
      aria-required={required}
    >
      <CalendarIcon class="size-4 shrink-0 opacity-60" />
      <span class="truncate {calendarValue ? '' : 'text-muted-foreground'}">{displayLabel}</span>
    </Popover.Trigger>
    {#if calendarValue}
      <button
        type="button"
        onclick={clear}
        class="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 outline-none focus-visible:ring-2"
        title={m.date_field_clear()}
        aria-label={m.date_field_clear()}
      >
        <X class="size-3.5" />
      </button>
    {/if}
  </div>
  <Popover.Content class="w-auto p-0" align="start">
    <Calendar
      type="single"
      value={calendarValue}
      onValueChange={handleChange}
      captionLayout="dropdown"
    />
  </Popover.Content>
</Popover.Root>
