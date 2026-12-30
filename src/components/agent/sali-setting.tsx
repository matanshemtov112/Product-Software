import { Card } from "@/components/form";
import { saliSettingForm } from "@/lib/agent/sali-actions";
import { Sali, SALI_NAME } from "./sali";

/** כרטיס בהגדרות: להציג או להסתיר את סלי בפינת המסך. כל משתמש בוחר לעצמו */
export function SaliSetting({ hidden, allowed, id = "sali" }: { hidden: boolean; allowed: boolean; id?: string }) {
  return (
    <Card title={`${SALI_NAME} בפינת המסך`} id={id}>
      <div className="flex flex-wrap items-center gap-4" data-sali-setting>
        <Sali mood={hidden ? "normal" : "happy"} size={56} />
        <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <p>
            {SALI_NAME} הוא העוזר החכם. הוא מחכה בפינת המסך בכל עמוד, ולחיצה עליו פותחת את העוזר. אפשר לגרור אותו לכל
            מקום במסך.
          </p>
          <p className="text-muted">
            {!allowed
              ? `${SALI_NAME} מופיע על המסך רק עם מנוי לעוזר.`
              : hidden
                ? `${SALI_NAME} מוסתר כרגע. העוזר עדיין זמין מהתפריט.`
                : `${SALI_NAME} מוצג. אם הוא מפריע, אפשר להסתיר אותו (רק אצלכם).`}
          </p>
        </div>
        {allowed && (
          <form action={saliSettingForm}>
            <input type="hidden" name="hidden" value={hidden ? "0" : "1"} />
            <button
              className={
                hidden
                  ? "rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink"
                  : "rounded-full border border-border px-4 py-2 text-sm font-medium hover:border-accent"
              }
            >
              {hidden ? `להציג את ${SALI_NAME}` : `להסתיר את ${SALI_NAME}`}
            </button>
          </form>
        )}
      </div>
    </Card>
  );
}
