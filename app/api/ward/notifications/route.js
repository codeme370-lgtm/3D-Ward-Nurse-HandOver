import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, writeWardAudit } from "@/lib/wardAuth";
import { wardConfigurationKey } from "@/lib/wardUnits";

const defaultPreferences = {
  handoverSentToMe: true,
  handoverAccepted: false,
  handoverWaitingOver15Minutes: false,
};

function getPreferencesKey(user) {
  return wardConfigurationKey(user.wardUnit, `profile-notifications:${user.id}`);
}

function normalizePreferences(value) {
  return {
    ...defaultPreferences,
    ...(value && typeof value === "object" && !Array.isArray(value) ? value : {}),
    handoverSentToMe: true,
  };
}

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in to view your notification preferences." }, { status: 401 });
    }

    const config = await prisma.wardConfiguration.findUnique({
      where: { key: getPreferencesKey(user) },
      select: { value: true },
    });
    return NextResponse.json({ preferences: normalizePreferences(config?.value) });
  } catch (error) {
    console.error("Unable to load Ward 3D notification preferences:", error);
    return NextResponse.json({ error: "Unable to load notification preferences." }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const user = await getWardUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in to update your notification preferences." }, { status: 401 });
    }

    const body = await request.json();
    const preferences = body?.preferences;
    if (
      !preferences
      || typeof preferences !== "object"
      || Array.isArray(preferences)
      || preferences.handoverSentToMe !== true
      || typeof preferences.handoverAccepted !== "boolean"
      || typeof preferences.handoverWaitingOver15Minutes !== "boolean"
    ) {
      return NextResponse.json({ error: "Choose valid notification preferences. Handover delivery notifications must remain on." }, { status: 400 });
    }

    const savedPreferences = {
      ...defaultPreferences,
      handoverAccepted: preferences.handoverAccepted,
      handoverWaitingOver15Minutes: preferences.handoverWaitingOver15Minutes,
    };
    const key = getPreferencesKey(user);
    const current = await prisma.wardConfiguration.findUnique({
      where: { key },
      select: { version: true },
    });
    const version = (current?.version || 0) + 1;
    const config = await prisma.wardConfiguration.upsert({
      where: { key },
      create: { key, value: savedPreferences, version, updatedBy: user.id },
      update: { value: savedPreferences, version, updatedBy: user.id },
      select: { value: true, version: true },
    });
    await writeWardAudit({
      user,
      request,
      action: "Notification preferences changed",
      details: { version: config.version },
    });

    return NextResponse.json({ preferences: normalizePreferences(config.value), version: config.version });
  } catch (error) {
    console.error("Unable to save Ward 3D notification preferences:", error);
    return NextResponse.json({ error: "Unable to save notification preferences." }, { status: 500 });
  }
}
