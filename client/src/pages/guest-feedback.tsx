import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { CheckCircle2 } from "lucide-react";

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
    <div className="flex gap-2 mt-2">
      {[5, 4, 3, 2, 1, 0].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          data-testid={`rating-${n}`}
          className={`w-10 h-10 rounded-lg text-sm font-semibold transition-all border-2 ${
            value === n
              ? "bg-[#1e3a5f] text-white border-[#1e3a5f] scale-110"
              : "bg-white text-[#1e3a5f] border-[#d4c5b0] hover:border-[#9a7352] hover:bg-[#f5f0eb]"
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
      <div className="min-h-screen flex items-center justify-center bg-[#f5f0eb]">
        <p className="text-[#5a4a3a]">Loading...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f0eb]">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold text-[#1e3a5f] mb-2">Cabin Not Found</h1>
          <p className="text-[#5a4a3a]">The cabin you're looking for doesn't exist.</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f0eb] px-4">
        <div className="text-center p-8 max-w-md">
          <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-[#1e3a5f] mb-2">Thank You!</h1>
          <p className="text-[#5a4a3a] text-lg">
            Your feedback for <span className="font-semibold">{cabin?.name}</span> has been submitted.
          </p>
          <p className="text-[#5a4a3a] mt-2">We hope you enjoyed your stay and look forward to welcoming you back!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f0eb]">
      <div className="bg-[#1e3a5f] text-white py-6 px-4 text-center">
        <h1 className="text-xl md:text-2xl font-bold" data-testid="text-feedback-title">
          Please rate us upon checking out of{" "}
          <span className="text-[#d4c5b0]">{cabin?.name}</span>
        </h1>
      </div>

      <div className="max-w-lg mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold text-[#1e3a5f] text-center mb-8" data-testid="text-feedback-subtitle">
          How Was Your Stay?
        </h2>

        <div className="space-y-8">
          {RATING_CATEGORIES.map((cat) => (
            <div key={cat.key}>
              <label className="block text-base font-semibold text-[#1e3a5f]">
                {cat.label}
              </label>
              {cat.description && (
                <p className="text-sm text-[#5a4a3a] mt-0.5">{cat.description}</p>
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
            <label className="block text-base font-semibold text-[#1e3a5f] mb-2">
              Additional Feedback
            </label>
            <p className="text-sm text-[#5a4a3a] mb-2">
              Your feedback is helpful for us to improve overall guest experience. Please share specific details
              regarding your ratings above, maintenance concerns, worn furniture issues, or other suggestions that
              could have improved your stay. Thank you for sharing your insights!
            </p>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={5}
              className="w-full rounded-lg border-2 border-[#d4c5b0] p-3 text-sm focus:border-[#9a7352] focus:outline-none focus:ring-1 focus:ring-[#9a7352] bg-white"
              placeholder="Share your thoughts..."
              data-testid="input-feedback-comments"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full py-3 rounded-lg text-white font-semibold text-lg transition-all bg-[#9a7352] hover:bg-[#7d5d3f] disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="button-checkout-submit"
          >
            {submitting ? "Submitting..." : "Checkout Now"}
          </button>
        </div>

        <div className="mt-12 pt-6 border-t border-[#d4c5b0] text-center">
          <p className="text-sm text-[#5a4a3a]">
            &copy; {new Date().getFullYear()} Heaven's Cabins. All Rights Reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
