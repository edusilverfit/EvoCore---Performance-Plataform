

export default function Logo() {

  return (

    <div className="flex flex-col items-center">

      <div className="relative">

        {/* Glow */}

        <div
          className="
            absolute
            inset-0
            scale-125
            blur-2xl
            bg-sky-500/40
            rounded-full
          "
        />

        {/* Símbolo */}

        <div
          className="
            relative
            w-28
            h-28
            flex
            items-center
            justify-center
          "
        >

          <div
            className="
              absolute
              w-24
              h-24
              rotate-45
              rounded-3xl
              bg-gradient-to-br
              from-sky-400
              via-cyan-300
              to-green-400
              animate-pulse
              "
        />

          <span
            className="
              text-slate-950
              text-4xl
              font-black
              z-10
            "
          >
            ↗
          </span>

        </div>

      </div>

      <h1
        className="
          mt-8
          text-6xl
          font-black
          text-white
          tracking-[0.35em]
        "
      >
        EVOCORE
      </h1>

      <p
        className="
          text-sky-400
          uppercase
          tracking-[0.4em]
          mt-3
          text-xs
        "
      >
        PERFORMANCE INTELLIGENCE
      </p>

    </div>
  );
}