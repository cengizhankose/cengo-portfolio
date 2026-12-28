import { useEffect, useRef } from "react";
import { enhanceSelect } from "../../styles/cengo/select.js";

// The design system's select: a native <select> that keeps the value, the
// form and the validation, with the system's own button and list on top.
// Without JavaScript (and in the prerendered HTML) the native one works.
export function Select({ value, children, ...props }) {
  const ref = useRef(null);
  useEffect(() => enhanceSelect(ref.current), []);
  // React sets the value without an event (the form clears after a send).
  useEffect(() => {
    ref.current.dispatchEvent(new Event("c-sync"));
  }, [value]);
  return (
    <div className="c-select">
      <select ref={ref} className="c-input" value={value} {...props}>
        {children}
      </select>
    </div>
  );
}
