import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { TicketInput } from '../api/types';
import { CATEGORIES, CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS } from '../constants';
import { Alert, Button, Field, inputClasses } from './ui';

type Errors = Partial<Record<keyof TicketInput, string>>;

/** Mirrors the API rules so users get instant feedback; the server remains the source of truth. */
function validate(values: TicketInput): Errors {
  const errors: Errors = {};
  const title = values.title.trim();
  const description = values.description.trim();
  if (title.length < 5) errors.title = 'Title must be at least 5 characters';
  else if (title.length > 150) errors.title = 'Title must be at most 150 characters';
  if (description.length < 10) errors.description = 'Description must be at least 10 characters';
  else if (description.length > 5000) errors.description = 'Description must be at most 5000 characters';
  return errors;
}

interface TicketFormProps {
  initialValues?: TicketInput;
  submitLabel: string;
  onSubmit: (values: TicketInput) => Promise<void>;
  onCancel: () => void;
}

const EMPTY: TicketInput = { title: '', description: '', category: 'technical', priority: 'medium' };

export function TicketForm({ initialValues = EMPTY, submitLabel, onSubmit, onCancel }: TicketFormProps) {
  const [values, setValues] = useState<TicketInput>(initialValues);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof TicketInput>(key: K, value: TicketInput[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const clientErrors = validate(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmit({ ...values, title: values.title.trim(), description: values.description.trim() });
    } catch (error) {
      if (error instanceof ApiError && error.details.length > 0) setErrors(error.fieldErrors() as Errors);
      setFormError(error instanceof Error ? error.message : 'Something went wrong');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {formError && <Alert>{formError}</Alert>}

      <Field label="Title" htmlFor="title" error={errors.title} hint="A short summary of the problem">
        <input
          id="title"
          className={inputClasses}
          value={values.title}
          onChange={(event) => set('title', event.target.value)}
          maxLength={150}
          placeholder="e.g. Unable to download my invoice"
          aria-invalid={Boolean(errors.title)}
          autoFocus
        />
      </Field>

      <Field
        label="Description"
        htmlFor="description"
        error={errors.description}
        hint="What happened, what you expected, and any steps to reproduce"
      >
        <textarea
          id="description"
          rows={7}
          className={inputClasses}
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
          maxLength={5000}
          aria-invalid={Boolean(errors.description)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" htmlFor="category" error={errors.category}>
          <select
            id="category"
            className={inputClasses}
            value={values.category}
            onChange={(event) => set('category', event.target.value as TicketInput['category'])}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Priority" htmlFor="priority" error={errors.priority}>
          <select
            id="priority"
            className={inputClasses}
            value={values.priority}
            onChange={(event) => set('priority', event.target.value as TicketInput['priority'])}
          >
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
