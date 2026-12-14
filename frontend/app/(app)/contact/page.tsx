
"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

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
    <main className="relative min-h-screen overflow-hidden bg-[#080d1c] text-white">

      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-indigo-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-20 h-96 w-96 rounded-full bg-blue-500/20 blur-[120px]" />

      {/* Navbar */}
      <header className="relative z-10 border-b border-white/10 bg-white/[0.03]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">

          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 font-bold shadow-lg shadow-indigo-500/30">
              AV
            </div>
            <span className="text-xl font-bold tracking-tight">
              AV <span className="text-indigo-400">StitchFlow</span>
            </span>
          </Link>

          <Link
            href="/"
            className="rounded-full border border-white/15 px-5 py-2 text-sm font-medium text-slate-300 transition hover:border-indigo-400 hover:bg-indigo-500/10 hover:text-white"
          >
            Back to Home →
          </Link>
        </div>
      </header>

      {/* Main Contact Section */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-24">

        <div className="mb-14 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">
            <span className="h-2 w-2 rounded-full bg-green-400" />
            We are here to help
          </span>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Let's Start a{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
              Conversation.
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-400 sm:text-lg">
            Have questions about AV StitchFlow? Need assistance with
            your tailoring business? Send us a message and let's talk.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">

          {/* Left Information Panel */}
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-indigo-600/20 via-blue-600/10 to-transparent p-8 sm:p-10">

            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full border border-white/5" />
            <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full border border-white/5" />

            <div className="relative">
              <span className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-300">
                Get in touch
              </span>

              <h2 className="mt-5 text-3xl font-bold leading-tight">
                We'd love to
                <br />
                hear from you.
              </h2>

              <p className="mt-5 max-w-sm leading-7 text-slate-400">
                Whether you have a question, feedback, or need help
                getting started, our team is ready to help.
              </p>

              <div className="mt-12 space-y-7">

                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/15 text-xl">
                    ✉
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Email Support
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-400">
                      Send your message using the contact form.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/15 text-xl">
                    ◷
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Quick Response
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-400">
                      We will review your message and get back to you.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-500/15 text-xl">
                    ✓
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Customer First
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-400">
                      Your questions and feedback matter to us.
                    </p>
                  </div>
                </div>

              </div>

              <div className="mt-14 rounded-2xl border border-white/10 bg-white/[0.05] p-5">
                <p className="text-sm font-medium text-slate-300">
                  AV StitchFlow
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Simplifying tailor shop management with smarter
                  order tracking and business tools.
                </p>
              </div>
            </div>
          </div>

          {/* Right Contact Form */}
          <div className="rounded-3xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl shadow-black/20 sm:p-10">

            <div className="mb-8">
              <h2 className="text-2xl font-bold tracking-tight">
                Send us a message
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Fill in the details below. Fields marked * are required.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">

              <div className="grid gap-5 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Your Name *
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="John Doe"
                    maxLength={100}
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Email Address *
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="john@example.com"
                    required
                  />
                </div>

              </div>

              <div className="grid gap-5 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    type="tel"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    maxLength={25}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Subject *
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    name="subject"
                    value={form.subject}
                    onChange={handleChange}
                    placeholder="How can we help?"
                    maxLength={150}
                    required
                  />
                </div>

              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Your Message *
                </label>
                <textarea
                  className="min-h-36 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  placeholder="Tell us how we can help you..."
                  maxLength={5000}
                  required
                />
                <p className="mt-2 text-right text-xs text-slate-400">
                  {form.message.length}/5000 characters
                </p>
              </div>

              {success && (
                <div
                  role="status"
                  className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700"
                >
                  ✓ {success}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="group flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-4 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:from-indigo-700 hover:to-blue-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Sending Message..." : "Send Message"}
                {!loading && (
                  <span className="transition group-hover:translate-x-1">
                    →
                  </span>
                )}
              </button>

              <p className="text-center text-xs text-slate-400">
                Your message will be sent securely to our support inbox.
              </p>

            </form>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-black/20">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-center sm:flex-row sm:px-8 sm:text-left">
          <p className="text-sm text-slate-400">
            © {new Date().getFullYear()} AV StitchFlow. All rights reserved.
          </p>

          <div className="flex items-center gap-6 text-sm text-slate-400">
            <Link href="/" className="transition hover:text-white">
              Home
            </Link>
            <Link href="/contact" className="transition hover:text-white">
              Contact
            </Link>
          </div>
        </div>
      </footer>

    </main>
  );
}
