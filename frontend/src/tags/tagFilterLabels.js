export function formatTagOption(name, count, formatter = new Intl.NumberFormat()) {
  return Number.isFinite(count) ? `${name} (${formatter.format(count)})` : name;
}
