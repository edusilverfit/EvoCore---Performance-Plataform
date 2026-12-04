
type Props = {
  title: string;
  value: string;
  icon: React.ReactNode;
  color:
    | "sky"
    | "green"
    | "violet"
    | "red";
};

const colors = {

  sky: `
    from-sky-500
    to-cyan-400
  `,

  green: `
    from-green-500
    to-emerald-400
  `,

  violet: `
    from-violet-500
    to-purple-400
  `,

  red: `
    from-red-500
    to-rose-400
  `
};

export default function AnalyticsCard({
  title,
  value,
  icon,
  color
}: Props) {

  return (

    <div

      

     className="
  bg-slate-950
  border
  border-slate-800
  rounded-3xl
  p-6
  shadow-xl
  cursor-pointer
  relative
  overflow-hidden

  transition-all
  duration-300

  hover:-translate-y-2
  hover:scale-[1.03]
  hover:border-sky-500/50
  hover:shadow-sky-500/20
  hover:shadow-2xl
"
    >

      {/* Glow */}

      <div
  className={`
    absolute
    -top-10
    -right-10
    w-24
    h-24
    rounded-full
    blur-3xl
    opacity-20
    bg-gradient-to-br
    ${colors[color]}
  `}
/>

      <div
        className="
          flex
          justify-between
          items-center
          relative
          z-10
        "
      >

        <span
          className="
            text-slate-400
            text-sm
          "
        >
          {title}
        </span>

        <div
          className={`
            w-12
            h-12
            rounded-2xl
            bg-gradient-to-br
            ${colors[color]}
            flex
            items-center
            justify-center
            text-slate-950
            shadow-lg
          `}
        >
          {icon}
        </div>

      </div>

      <h2
  className="
    text-5xl
    font-black
    mt-6
    text-white
  "
>
  {value}
</h2>

    </div>
  );
}