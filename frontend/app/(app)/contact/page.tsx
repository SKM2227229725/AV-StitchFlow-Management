"use client";

import { useState, FormEvent } from "react";
import { api } from "@/lib/api";
import { Button, Card, Input, PageHeader, Textarea } from "@/components/ui";

export default function ContactPage() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSuccess("");
    setError("");

    try {
      const result = await api<{
        success: boolean;
        message: string;
      }>("/contact/", {
        method: "POST",
        body: form,
        auth: false,
      });

      setSuccess(result.message || "Message sent successfully!");
      setForm({
        name: "",
        email: "",
        phone: "",
        subject: "",
        message: "",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contact us"
        subtitle="Send a message to the AV StitchFlow support team."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Name"
                name="name"
                placeholder="Your name"
                required
                value={form.name}
                onChange={handleChange}
              />
              <Input
                label="Email"
                name="email"
                type="email"
                placeholder="you@example.com"
                required
                value={form.email}
                onChange={handleChange}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Phone"
                name="phone"
                inputMode="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={handleChange}
              />
              <Input
                label="Subject"
                name="subject"
                placeholder="How can we help?"
                required
                value={form.subject}
                onChange={handleChange}
              />
            </div>

            <Textarea
              label="Message"
              name="message"
              rows={4}
              placeholder="Describe your question or issue..."
              required
              value={form.message}
              onChange={handleChange}
            />

            {success && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {success}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={loading}>
                Send message
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-5 h-fit space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Support</h2>
          <div className="space-y-3 text-sm text-slate-600">
            {process.env.NEXT_PUBLIC_SUPPORT_EMAIL && (
              <div>
                <div className="text-xs font-medium text-slate-500">Email</div>
                <div className="mt-0.5 text-slate-900">
                  {process.env.NEXT_PUBLIC_SUPPORT_EMAIL}
                </div>
              </div>
            )}
            <div>
              <div className="text-xs font-medium text-slate-500">Response time</div>
              <div className="mt-0.5 text-slate-900">Within 1 business day</div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
