"use client";

import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export type SiriOrbState = "idle" | "thinking" | "streaming" | "done";

export type SiriOrbProps = {
  className?: string;
  size?: string;
  state?: SiriOrbState;
};

export const SiriOrb = ({
  className,
  size = "24px",
  state = "idle",
}: SiriOrbProps) => {
  const isThinking = state === "thinking";
  const isStreaming = state === "streaming";
  const isActive = isThinking || isStreaming;

  return (
    <div 
      className={cn("relative rounded-full flex items-center justify-center border shadow-xs", className)}
      style={{ width: size, height: size, background: 'var(--bg-container)', borderColor: 'var(--border-default)' }}
    >
      <motion.div
        className="absolute inset-0 rounded-full"
        animate={{
          background: isActive
            ? "radial-gradient(circle at 50% 50%, #3b82f6, transparent 70%)"
            : "radial-gradient(circle at 50% 50%, #9ca3af, transparent 70%)",
          scale: isActive ? [1, 1.2, 1] : 1,
          opacity: isActive ? [0.4, 0.8, 0.4] : 0.2
        }}
        transition={{
          duration: isThinking ? 2 : isStreaming ? 1 : 0,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
      <div className="absolute inset-[3px] rounded-full" style={{ background: 'var(--bg-container)' }} />
      <motion.div
        className="absolute inset-[4px] rounded-full"
        animate={{
          background: isActive
            ? "radial-gradient(circle at 50% 50%, #2563eb, transparent 70%)"
            : "radial-gradient(circle at 50% 50%, #6b7280, transparent 70%)",
          scale: isActive ? [1, 1.1, 1] : 1,
          rotate: isActive ? [0, 180, 360] : 0
        }}
        transition={{
          duration: isThinking ? 3 : isStreaming ? 1.5 : 0,
          repeat: Infinity,
          ease: "linear"
        }}
      />
    </div>
  );
};

export default SiriOrb;
