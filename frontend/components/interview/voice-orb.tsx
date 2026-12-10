import Image from "next/image";

export function VoiceOrb({ remaining }: { remaining?: number }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-[clamp(9rem,24vmin,14rem)]"
    >
      <Image
        width={208}
        height={208}
        alt=""
        src="/voice-orb.svg"
        className="block w-full"
      />
      {remaining !== undefined && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="absolute -inset-[6%] size-[112%] -rotate-90 fill-none stroke-[1.3]"
        >
          <circle cx="50" cy="50" r="48" className="stroke-rule" />
          <circle
            cx="50"
            cy="50"
            r="48"
            pathLength="180"
            className="stroke-primary"
            strokeDasharray={`${remaining} 180`}
          />
        </svg>
      )}
    </div>
  );
}
