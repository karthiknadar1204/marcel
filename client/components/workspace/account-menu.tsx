"use client";

import Link from "next/link";
import { IconChevronDown, IconPlug, IconBook2 } from "@tabler/icons-react";
import {
  Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger,
} from "@/components/ui/popover";
import { SignOut } from "@/components/auth/sign-out";

export function AccountMenu({ name, email, workspace }: { name: string; email: string; workspace: string }) {
  const initials = (name.trim() || email).split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("");

  return (
    <Popover>
      <PopoverTrigger className="profile-trigger" aria-label="Account menu">
        <span className="profile-avatar" aria-hidden="true">{initials.toUpperCase()}</span>
        <IconChevronDown size={14} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="profile-popover">
        <PopoverHeader>
          <PopoverTitle>{name || email}</PopoverTitle>
          <PopoverDescription>{email}</PopoverDescription>
        </PopoverHeader>
        <Link className="account-link" href={`/${workspace}/account`}><IconPlug />Connections</Link>
        <Link className="account-link" href="/#workflow"><IconBook2 />Deployment guide</Link>
        <SignOut />
      </PopoverContent>
    </Popover>
  );
}
