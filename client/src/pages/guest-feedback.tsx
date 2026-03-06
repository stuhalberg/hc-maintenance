import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { CheckCircle2 } from "lucide-react";
import logoPath from "@assets/heavens-cabins-logo.png";

interface CabinData {
  unitId: string;
  name: string;
}

const RATING_CATEGORIES = [
  {
    key: "cleanliness",
    label: "Cleanliness of Cabin",
    description: null,
  },
  {
    key: "suppliesQuality",
    label: "Quality of Supplies",
    description: "(Consumables, linens, towels, toilet paper, toiletries, etc.)",
  },
  {
    key: "physicalCondition",
    label: "Physical Condition of Cabin",
    description: "(Overall wear, paint, floors, decks, walls, etc.)",
  },
  {
    key: "furnishingsCondition",
    label: "Condition of Furnishings",
    description: "(Furniture, game room items, appliances, kitchen items, etc.)",
  },
] as const;

type RatingKey = typeof RATING_CATEGORIES[number]["key"];

function RatingSelector({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-2 mt-3">
      {[5, 4, 3, 2, 1, 0].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          data-testid={`rating-${n}`}
          style={{ fontFamily: "'Lato', sans-serif" }}
          className={`w-11 h-11 rounded-full text-sm font-bold transition-all border-2 ${
            value === n
              ? "bg-[#9a7352] text-white border-[#9a7352] scale-110 shadow-md"
              : "bg-white text-[#3d5a73] border-[#c8bfb3] hover:border-[#9a7352] hover:text-[#9a7352]"
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export default function GuestFeedbackPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "";

  const [cabin, setCabin] = useState<CabinData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [ratings, setRatings] = useState<Record<RatingKey, number | null>>({
    cleanliness: null,
    suppliesQuality: null,
    physicalCondition: null,
    furnishingsCondition: null,
  });
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<RatingKey, boolean>>({
    cleanliness: false,
    suppliesQuality: false,
    physicalCondition: false,
    furnishingsCondition: false,
  });

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/public/cabins/${slug}`)
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setCabin(data);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmit = async () => {
    const newErrors: Record<RatingKey, boolean> = {
      cleanliness: ratings.cleanliness === null,
      suppliesQuality: ratings.suppliesQuality === null,
      physicalCondition: ratings.physicalCondition === null,
      furnishingsCondition: ratings.furnishingsCondition === null,
    };
    setErrors(newErrors);
    if (Object.values(newErrors).some(Boolean)) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cabinId: cabin!.unitId,
          cleanliness: ratings.cleanliness,
          suppliesQuality: ratings.suppliesQuality,
          physicalCondition: ratings.physicalCondition,
          furnishingsCondition: ratings.furnishingsCondition,
          comments: comments.trim() || null,
        }),
      });
      if (res.ok) {
        setSubmitted(true);
      }
    } catch {
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white" style={{ fontFamily: "'Lato', sans-serif" }}>
        <p className="text-[#3d5a73]">Loading...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white" style={{ fontFamily: "'Lato', sans-serif" }}>
        <div className="text-center p-8">
          <img src={logoPath} alt="Heaven's Cabins" className="h-16 mx-auto mb-6" />
          <h1 className="text-2xl text-[#3d5a73] mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>Cabin Not Found</h1>
          <p className="text-[#6b7b8a]">The cabin you're looking for doesn't exist.</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white px-4" style={{ fontFamily: "'Lato', sans-serif" }}>
        <div className="text-center p-8 max-w-md">
          <img src={logoPath} alt="Heaven's Cabins" className="h-16 mx-auto mb-6" />
          <CheckCircle2 className="w-14 h-14 text-[#9a7352] mx-auto mb-4" />
          <h1 className="text-3xl text-[#3d5a73] mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>Thank You!</h1>
          <p className="text-[#3d5a73] text-lg" style={{ fontFamily: "'Lato', sans-serif" }}>
            Your feedback for <span className="font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>{cabin?.name}</span> has been submitted.
          </p>
          <p className="text-[#6b7b8a] mt-3">We hope you enjoyed your stay and look forward to welcoming you back!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "'Lato', sans-serif" }}>
      <div className="bg-[#3d5a73] py-6 px-4 text-center">
        <img src={logoPath} alt="Heaven's Cabins" className="h-14 md:h-16 mx-auto mb-4" data-testid="img-logo" />
        <h1
          className="text-xl md:text-2xl text-white italic"
          style={{ fontFamily: "'Playfair Display', serif" }}
          data-testid="text-feedback-title"
        >
          Please rate us upon checking out of{" "}
          <span className="text-[#d4c5b0] font-semibold">{cabin?.name}</span>
        </h1>
      </div>

      <div className="max-w-lg mx-auto px-4 py-10">
        <h2
          className="text-3xl text-[#3d5a73] text-center mb-10 italic"
          style={{ fontFamily: "'Playfair Display', serif" }}
          data-testid="text-feedback-subtitle"
        >
          How Was Your Stay?
        </h2>

        <div className="space-y-8">
          {RATING_CATEGORIES.map((cat) => (
            <div key={cat.key}>
              <label
                className="block text-base font-bold text-[#3d5a73]"
                style={{ fontFamily: "'Lato', sans-serif" }}
              >
                {cat.label}
              </label>
              {cat.description && (
                <p className="text-sm text-[#6b7b8a] mt-0.5" style={{ fontFamily: "'Lato', sans-serif" }}>
                  {cat.description}
                </p>
              )}
              <RatingSelector
                value={ratings[cat.key]}
                onChange={(v) => {
                  setRatings((prev) => ({ ...prev, [cat.key]: v }));
                  setErrors((prev) => ({ ...prev, [cat.key]: false }));
                }}
              />
              {errors[cat.key] && (
                <p className="text-red-600 text-sm mt-1" data-testid={`error-${cat.key}`}>This field is required.</p>
              )}
            </div>
          ))}

          <div>
            <p className="text-sm text-[#3d5a73] mb-3 leading-relaxed" style={{ fontFamily: "'Lato', sans-serif" }}>
              Your feedback is helpful for us to improve overall guest experience. Please share specific details
              regarding your ratings above, maintenance concerns, worn furniture issues, or other suggestions that
              could have improved your stay. Thank you for sharing your insights!
            </p>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={5}
              style={{ fontFamily: "'Lato', sans-serif" }}
              className="w-full rounded-lg border border-[#c8bfb3] p-3 text-sm text-[#3d5a73] focus:border-[#9a7352] focus:outline-none focus:ring-1 focus:ring-[#9a7352] bg-white"
              placeholder="Share your thoughts..."
              data-testid="input-feedback-comments"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{ fontFamily: "'Lato', sans-serif" }}
            className="w-full py-3.5 rounded-lg text-white font-bold text-base tracking-wide uppercase transition-all bg-[#9a7352] hover:bg-[#7d5d3f] disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            data-testid="button-checkout-submit"
          >
            {submitting ? "Submitting..." : "Checkout Now"}
          </button>
        </div>

        <div className="mt-16 pt-6 border-t border-[#e5ddd3] text-center">
          <p className="text-xs text-[#6b7b8a]" style={{ fontFamily: "'Lato', sans-serif" }}>
            &copy; {new Date().getFullYear()}{" "}
            <a href="https://www.heavenscabins.com" className="text-[#9a7352] hover:underline" target="_blank" rel="noopener noreferrer">
              Heaven's Cabins
            </a>
            . All Rights Reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
