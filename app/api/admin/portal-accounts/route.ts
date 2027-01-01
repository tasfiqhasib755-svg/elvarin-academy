import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roles = new Set(["student", "guardian", "teacher"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = (v: unknown) =>
  typeof v === "string" ? v.trim() : "";

function reply(payload: object, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, private"
    }
  });
}

function error(message: string, status = 400) {
  return reply({ error: message }, status);
}

// Put the one-time token in a fragment, which is not sent in an HTTP request.
// The setup page verifies it only after an explicit user action.
function setupDetails(redirectTo: string, properties: { hashed_token?: string; email_otp?: string }) {
  const token = properties.hashed_token;
  if (!token) throw new Error("Missing activation token");
  const link = new URL(redirectTo);
  link.hash = new URLSearchParams({ setup_token: token }).toString();
  return { action_link: link.toString(), setup_code: properties.email_otp || "" };
}


export async function POST(request: Request) {

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const secret =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  const siteUrl = process.env.ELVARIN_SITE_URL;

  if (!url || !publicKey || !secret || !siteUrl) {
    return error(
      "Account creation is not configured. Ask the project owner to finish server setup.",
      503
    );
  }

  let redirectTo: string;

  try {
    const base = new URL(siteUrl);

    if (
      (base.protocol !== "https:" &&
        !(base.protocol === "http:" &&
          base.hostname === "localhost")) ||
      base.username ||
      base.password
    ) {
      throw new Error();
    }

    redirectTo = new URL(
      "/portal/setup",
      base.origin
    ).toString();

  } catch {
    return error(
      "The account activation address is not configured correctly.",
      503
    );
  }

  const bearer = request.headers.get("authorization");

  if (!bearer?.startsWith("Bearer ") ||
      bearer.length > 12000) {
    return error(
      "Please sign in as an administrator.",
      401
    );
  }

  const token = bearer.slice(7);

  const opts = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  };

  const auth = createClient(url, publicKey, opts);
  const privileged = createClient(url, secret, opts);

  try {

    const {
      data: actor,
      error: authError
    } = await auth.auth.getUser(token);

    if (authError || !actor.user) {
      return error(
        "Your session has expired. Please sign in again.",
        401
      );
    }

    const {
      data: profile,
      error: profileError
    } = await privileged
      .from("ea_profiles")
      .select("role")
      .eq("user_id", actor.user.id)
      .maybeSingle();

    if (profileError || profile?.role !== "admin") {
      return error(
        "Administrator access required.",
        403
      );
    }

    const raw = await request.text();

    if (raw.length > 8000) {
      return error("Request is too large.", 413);
    }

    let body: Record<string, unknown>;

    try {
      const parsed = JSON.parse(raw);

      if (!parsed ||
          typeof parsed !== "object" ||
          Array.isArray(parsed)) {
        throw new Error();
      }

      body = parsed;

    } catch {
      return error("Invalid request.");
    }

    if (body.action === "reset") {

      const target = str(body.user_id);

      if (
        !uuid.test(target) ||
        target === actor.user.id ||
        body.authorized_recipient !== true
      ) {
        return error(
          "Confirm the intended recipient first."
        );
      }

      const {
        data: targetProfile,
        error: targetError
      } = await privileged
        .from("ea_profiles")
        .select("role")
        .eq("user_id", target)
        .maybeSingle();

      if (
        targetError ||
        !targetProfile ||
        !roles.has(targetProfile.role)
      ) {
        return error(
          "Select an existing non-admin portal account."
        );
      }

      const {
        data: targetAuth,
        error: targetAuthError
      } = await privileged.auth.admin.getUserById(target);

      const targetEmail = targetAuth.user?.email;

      if (targetAuthError || !targetEmail) {
        return error(
          "The account does not have a usable email address."
        );
      }

      const {
        data: link,
        error: linkError
      } = await privileged.auth.admin.generateLink({
        type: "recovery",
        email: targetEmail,
        options: { redirectTo }
      });

      if (linkError || !link?.properties?.hashed_token) {
        return error(
          "Could not prepare the access link. Try again later.",
          502
        );
      }

      return reply({
        email: targetEmail,
        ...setupDetails(redirectTo, link.properties)
      });
    }

    if (body.action !== "create") {
      return error("Invalid account action.");
    }

    const displayName = str(body.display_name);
    const email = str(body.email).toLowerCase();
    const role = str(body.role);
    const studentId = str(body.student_id);
    const className = str(body.class_name);

    if (
      !roles.has(role) ||
      !displayName ||
      displayName.length > 100 ||
      email.length > 150 ||
      !emailPattern.test(email)
    ) {
      return error(
        "Enter a valid name, email and portal role."
      );
    }

    if (body.authorized_recipient !== true) {
      return error(
        "Confirm that the address belongs to the intended recipient."
      );
    }

    if (role === "student" || role === "guardian") {

      if (!uuid.test(studentId)) {
        return error(
          "Select the student's existing record."
        );
      }

      const {
        data: student,
        error: studentError
      } = await privileged
        .from("students")
        .select("id,status")
        .eq("id", studentId)
        .maybeSingle();

      if (
        studentError ||
        !student ||
        student.status !== "active"
      ) {
        return error("Select an active student.");
      }

      if (role === "student") {

        const {
          data: existingLinks,
          error: existingError
        } = await privileged
          .from("ea_student_links")
          .select("user_id")
          .eq("student_id", studentId);

        if (existingError) {
          return error(
            "Could not verify existing student access.",
            502
          );
        }

        if (existingLinks?.length) {

          const {
            data: existingProfiles,
            error: existingProfileError
          } = await privileged
            .from("ea_profiles")
            .select("user_id")
            .in(
              "user_id",
              existingLinks.map(
                (l: { user_id: string }) => l.user_id
              )
            )
            .eq("role", "student")
            .limit(1);

          if (existingProfileError) {
            return error(
              "Could not verify existing student access.",
              502
            );
          }

          if (existingProfiles?.length) {
            return error(
              "This student already has a linked student login. Reissue an access link instead.",
              409
            );
          }
        }
      }

    } else {

      if (!className || className.length > 60) {
        return error("Select an existing class.");
      }

      const [pupils, batches] = await Promise.all([

        privileged
          .from("students")
          .select("id")
          .eq("class_name", className)
          .limit(1),

        privileged
          .from("ea_batches")
          .select("id")
          .eq("name", className)
          .limit(1)

      ]);

      if (
        pupils.error ||
        batches.error ||
        (!pupils.data?.length && !batches.data?.length)
      ) {
        return error(
          "Select an existing class or batch."
        );
      }
    }

    const {
      data: created,
      error: createError
    } = await privileged.auth.admin.createUser({

      email,
      password: randomBytes(32).toString("base64url") + "!aA9",
      email_confirm: true

    });

    if (createError || !created.user) {
      return error(
        "Account could not be created. The email may already be registered; use the existing account or verify the address.",
        409
      );
    }

    const id = created.user.id;

    try {

      const { error: roleError } = await privileged
        .from("ea_profiles")
        .insert({
          user_id: id,
          display_name: displayName,
          role
        });

      if (roleError) {
        throw new Error("role");
      }

      const { error: linkError } = role === "teacher"

        ? await privileged
          .from("ea_teacher_classes")
          .insert({
            user_id: id,
            class_name: className
          })

        : await privileged
          .from("ea_student_links")
          .insert({
            user_id: id,
            student_id: studentId
          });

      if (linkError) {
        throw new Error("assignment");
      }

      const {
        data: link,
        error: activationError
      } = await privileged.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo }
      });

      if (
        activationError ||
        !link?.properties?.hashed_token
      ) {
        throw new Error("activation");
      }

      return reply({
        email,
        ...setupDetails(redirectTo, link.properties)
      }, 201);

    } catch {

      const { error: cleanupError } =
        await privileged.auth.admin.deleteUser(id);

      return error(
        cleanupError
          ? "Account setup did not finish and cleanup could not be confirmed. Ask the administrator to review the account before retrying."
          : "Account setup did not finish; the newly created account was removed. Please retry.",
        502
      );
    }

  } catch {
    return error(
      "Account service is temporarily unavailable. Please check account settings before retrying.",
      503
    );
  }
}
