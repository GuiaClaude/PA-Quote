/** An open journal with ruled lines, drawn from the eBook's lined pages. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className ?? "size-10"} aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="#123b5d" />
      <path d="M24 15.5c-3.6-2.6-8-3.4-12.5-2.9v20c4.500-.5 8.900.3 12.500 2.900 3.600-2.600 8-3.400 12.500-2.900v-20c-4.500-.5-8.900.3-12.500 2.900Z" fill="#fff" />
      <path d="M24 15.500v20" stroke="#123b5d" strokeWidth="1.600" />
      <path d="M14.500 18.300c2.300 0 4.500.4 6.500 1.300M14.500 22.800c2.300 0 4.500.4 6.500 1.300M14.500 27.300c2.300 0 4.500.4 6.500 1.300M33.500 18.300c-2.300 0-4.500.4-6.500 1.300M33.500 22.800c-2.300 0-4.500.4-6.500 1.300" stroke="#87ceeb" strokeWidth="1.800" strokeLinecap="round" fill="none" />
    </svg>
  );
}
