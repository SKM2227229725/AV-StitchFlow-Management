import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <SignIn
        appearance={{
          variables: { colorPrimary: "#4f46e5" },
          elements: { card: "bg-white shadow-sm border border-slate-200 rounded-xl" },
        }}
      />
    </div>
  );
}
