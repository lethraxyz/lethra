/* The reference's large "about" paragraph whose words light up with scroll (Motion.tsx scrubs .statement .w). */
const TEXT = [
  "Every order tells someone something.",
  "A swap tells your RPC provider its size and your limit before it is in a block, and tells everyone once it is.",
  "A public book tells everyone how much of your order is left.",
  { em: "Lethra shows you who, what and when, from real data, before you sign." },
] as const;

export function Statement() {
  let k = 0;
  return (
    <p className="statement m-0">
      {TEXT.map((part, i) => {
        const text = typeof part === "string" ? part : part.em;
        const words = text.split(" ").map((w) => (
          <span key={k++} className="w">
            {w}{" "}
          </span>
        ));
        return typeof part === "string" ? <span key={i}>{words}</span> : <em key={i}>{words}</em>;
      })}
    </p>
  );
}
