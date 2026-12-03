"use client";

import { useRef } from "react";
import { useScrollReveal } from "../lib/animation";

type Props = {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

export default function AnimatedCard({ children, className, style }: Props) {
  const divRef = useRef<HTMLDivElement>(null);
  useScrollReveal(divRef);
  return (
    <div ref={divRef} className={className} style={style}>
      {children}
    </div>
  );
}
