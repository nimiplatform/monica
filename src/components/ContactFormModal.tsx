import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { NewContactInput } from '../crm/operations';
import type { Contact, ContactCategory, IdentityTone } from '../crm/types';
import { TONE_HEX } from './Avatar';

interface ContactFormModalProps {
  existing?: Contact | null;
  onClose: () => void;
  onSave: (input: NewContactInput, existingId?: string) => void;
}

const TONES: IdentityTone[] = ['indigo', 'sage', 'amber', 'violet', 'teal', 'rose'];

export const ContactFormModal: React.FC<ContactFormModalProps> = ({
  existing,
  onClose,
  onSave,
}) => {
  const [firstName, setFirstName] = useState(existing?.firstName ?? '');
  const [lastName, setLastName] = useState(existing?.lastName ?? '');
  const [nickname, setNickname] = useState(existing?.nickname ?? '');
  const [pronouns, setPronouns] = useState(existing?.pronouns ?? '');
  const [relationshipToMe, setRelationshipToMe] = useState(existing?.relationshipToMe ?? 'Friend');
  const [category, setCategory] = useState<ContactCategory>(existing?.category ?? 'friend');
  const [tone, setTone] = useState<IdentityTone>(existing?.tone ?? 'indigo');
  const [favourite, setFavourite] = useState(existing?.favourite ?? false);
  const [birthday, setBirthday] = useState(existing?.birthday ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [jobTitle, setJobTitle] = useState(existing?.jobTitle ?? '');
  const [company, setCompany] = useState(existing?.company ?? '');
  const [howWeMet, setHowWeMet] = useState(existing?.howWeMet ?? '');
  const [bio, setBio] = useState(existing?.bio ?? '');
  const [coffeeOrTea, setCoffeeOrTea] = useState(existing?.coffeeOrTea ?? '');
  const [foodText, setFoodText] = useState(existing?.foodPreferences.join(', ') ?? '');
  const [allergiesText, setAllergiesText] = useState(existing?.allergies.join(', ') ?? '');
  const [tagsText, setTagsText] = useState(existing?.tags.join(', ') ?? '');

  const splitCsv = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) return;
    onSave(
      {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        nickname: nickname.trim(),
        pronouns: pronouns.trim(),
        relationshipToMe: relationshipToMe.trim(),
        category,
        tone,
        favourite,
        birthday: birthday.trim() || undefined,
        email: email.trim(),
        phone: phone.trim(),
        location: location.trim(),
        jobTitle: jobTitle.trim(),
        company: company.trim(),
        howWeMet: howWeMet.trim(),
        bio: bio.trim(),
        coffeeOrTea: coffeeOrTea.trim(),
        foodPreferences: splitCsv(foodText),
        allergies: splitCsv(allergiesText),
        tags: splitCsv(tagsText),
      },
      existing?.id,
    );
    onClose();
  };

  return (
    <div
      data-testid="contact-form-modal"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? 'Edit contact' : 'Add contact'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-hairline bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 className="text-[16px] font-semibold text-ink">
            {existing ? `Edit ${existing.firstName}` : 'Add someone to your vault'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-body">
              First name *
              <input
                type="text"
                required
                data-testid="contact-form-firstname"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13.5px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Last name
              <input
                type="text"
                data-testid="contact-form-lastname"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13.5px] text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-body">
              Relationship to you
              <input
                type="text"
                data-testid="contact-form-relationship"
                value={relationshipToMe}
                onChange={(e) => setRelationshipToMe(e.target.value)}
                placeholder="Sister, Best Friend..."
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Circle
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ContactCategory)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              >
                <option value="family">Family</option>
                <option value="friend">Friend</option>
                <option value="work">Work & Mentors</option>
                <option value="community">Community</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-body">
              Birthday
              <input
                type="date"
                data-testid="contact-form-birthday"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-body">
              Nickname
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Pronouns
              <input
                type="text"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                placeholder="she/her, he/him, they/them"
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <div className="text-xs font-medium text-body">
              Avatar color
              <div className="mt-2 flex items-center gap-2">
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-label={`Color ${t}`}
                    onClick={() => setTone(t)}
                    className={`h-6 w-6 rounded-full cursor-pointer ${
                      tone === t ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : ''
                    }`}
                    style={{ backgroundColor: TONE_HEX[t].bg }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-body">
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Phone
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Location
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Portland, OR"
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-body">
              Job title
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Company / studio
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-body">
            How we met
            <input
              type="text"
              value={howWeMet}
              onChange={(e) => setHowWeMet(e.target.value)}
              className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            />
          </label>

          <label className="block text-xs font-medium text-body">
            About / summary
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-body">
              Food preferences (comma-separated)
              <input
                type="text"
                value={foodText}
                onChange={(e) => setFoodText(e.target.value)}
                placeholder="Ramen, Sourdough, Matcha"
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Allergies / dietary limits (comma-separated)
              <input
                type="text"
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="Peanuts, Dairy"
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-body">
              Coffee / tea order
              <input
                type="text"
                value={coffeeOrTea}
                onChange={(e) => setCoffeeOrTea(e.target.value)}
                placeholder="Oat flat white, iced matcha..."
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-body">
              Tags (comma-separated)
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Family, Book Club, Coffee"
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={favourite}
              onChange={(e) => setFavourite(e.target.checked)}
              className="h-4 w-4 rounded border-hairline"
            />
            Pin to Favourite people on Dashboard
          </label>

          <div className="flex justify-end gap-2 border-t border-hairline pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-hairline px-3.5 py-2 text-xs font-medium text-body hover:bg-hover cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="contact-form-submit"
              className="rounded-lg bg-action-primary px-4 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
            >
              {existing ? 'Save changes' : 'Create contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
