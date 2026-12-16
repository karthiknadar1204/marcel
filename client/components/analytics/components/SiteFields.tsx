import { Button } from '@/components/ui/button';
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger,
} from '@/components/ui/combobox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const FALLBACK_TIMEZONES = ['UTC', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];

let timezones: { value: string; label: string }[] | undefined;

function timezoneOptions() {
  if (timezones) return timezones;
  let names: string[];
  try {
    names = Intl.supportedValuesOf('timeZone');
  } catch {
    names = FALLBACK_TIMEZONES;
  }
  if (!names.includes('UTC')) names = ['UTC', ...names];
  const now = new Date();
  timezones = names.map((tz) => {
    const offset = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value;
    return { value: tz, label: offset ? `${tz.replace(/_/g, ' ')} (${offset})` : tz };
  });
  return timezones;
}

type ChoiceProps = { id: string; value: string; onChange: (value: string) => void };

export function TimezoneSelect({ id, value, onChange }: ChoiceProps) {
  const zones = timezoneOptions();
  const selected = zones.find(zone => zone.value === value);
  const options = selected ? zones : [{ value, label: value }, ...zones];
  return <Combobox items={options} value={selected ?? options[0]} autoHighlight
    itemToStringLabel={item => item.label} isItemEqualToValue={(a, b) => a.value === b.value}
    onValueChange={item => { if (item) onChange(item.value); }}>
    <ComboboxTrigger id={id} render={<Button type="button" variant="outline" className="h-10 w-full min-w-0 justify-between" />}>
      <span className="truncate">{selected?.label ?? value}</span>
    </ComboboxTrigger>
    <ComboboxContent className="min-w-0">
      <ComboboxInput aria-label="Search time zones" showTrigger={false} placeholder="Search time zones…" />
      <ComboboxEmpty>No matching time zones</ComboboxEmpty>
      <ComboboxList>{(zone: typeof options[number]) =>
        <ComboboxItem key={zone.value} value={zone}>{zone.label}</ComboboxItem>}
      </ComboboxList>
    </ComboboxContent>
  </Combobox>;
}

export function Choice({ id, value, onChange, options }: ChoiceProps & { options: string[] }) {
  return <Select value={value} onValueChange={item => { if (item) onChange(item); }}>
    <SelectTrigger id={id} className="min-h-10 w-full"><SelectValue /></SelectTrigger>
    <SelectContent align="start" alignItemWithTrigger={false}>
      {options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}
    </SelectContent>
  </Select>;
}

const currencies = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD', 'JPY', 'BRL'];

export function CurrencySelect(props: ChoiceProps) {
  return <Choice {...props} options={currencies.includes(props.value) ? currencies : [props.value, ...currencies]} />;
}
