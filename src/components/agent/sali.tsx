/** סלי, הדמות של העוזר החכם: סל קש עם גזר ועלה. שלושה פרצופים לפי מה שקורה. */
export type SaliMood = "normal" | "think" | "happy";

export const SALI_NAME = "סלי";

export function Sali({
  mood = "normal",
  size = 40,
  className = "",
}: {
  mood?: SaliMood;
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/mascot/sali-${mood}.svg`}
      alt=""
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none ${className}`}
      data-sali={mood}
    />
  );
}
