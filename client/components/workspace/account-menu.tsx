"use client";

import { IconChevronDown } from "@tabler/icons-react";
import {
  Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger,
} from "@/components/ui/popover";
import { SignOut } from "@/components/auth/sign-out";

export function AccountMenu({ name, email }: { name: string; email: string }) {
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
        <SignOut />
      </PopoverContent>
    </Popover>
  );
}
