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
      className={cn("relative rounded-full flex items-center justify-center bg-background border border-border shadow-sm", className)}
      style={{ width: size, height: size }}
    >
      <motion.div
        className="absolute inset-0 rounded-full"
        animate={{
          background: isActive
            ? "radial-gradient(circle at 50% 50%, var(--color-blue-400), transparent 70%)"
            : "radial-gradient(circle at 50% 50%, var(--color-gray-400), transparent 70%)",
          scale: isActive ? [1, 1.2, 1] : 1,
          opacity: isActive ? [0.4, 0.8, 0.4] : 0.2
        }}
        transition={{
          duration: isThinking ? 2 : isStreaming ? 1 : 0,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
      <div className="absolute inset-[3px] rounded-full bg-background" />
      <motion.div
        className="absolute inset-[4px] rounded-full"
        animate={{
          background: isActive
            ? "radial-gradient(circle at 50% 50%, var(--color-blue-500), transparent 70%)"
            : "radial-gradient(circle at 50% 50%, var(--color-gray-500), transparent 70%)",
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
