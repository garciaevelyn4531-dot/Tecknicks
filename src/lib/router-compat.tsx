/**
 * Compatibility layer that maps the small react-router-dom surface used by the
 * migrated pages onto TanStack Router primitives.
 */
import {
  Link as TanstackLink,
  Outlet,
  useLocation as useTanstackLocation,
  useNavigate as useTanstackNavigate,
  useParams,
  useRouter,
} from "@tanstack/react-router";
import { forwardRef, useEffect, type AnchorHTMLAttributes, type ReactNode } from "react";

export { Outlet, useParams };

const AnyLink = TanstackLink as unknown as React.ComponentType<any>;

type NavigateOptions = { replace?: boolean; state?: unknown };

export function useNavigate() {
  const navigate = useTanstackNavigate() as unknown as (opts: any) => void;
  const router = useRouter();

  return (to: string | number, options?: NavigateOptions) => {
    if (typeof to === "number") {
      if (to < 0) router.history.back();
      else router.history.forward();
      return;
    }
    const [pathAndSearch, hash] = to.split("#");
    const [pathname, search] = (pathAndSearch ?? "").split("?");
    navigate({
      to: pathname || "/",
      search: search ? Object.fromEntries(new URLSearchParams(search)) : undefined,
      hash: hash || undefined,
      replace: options?.replace,
      state: options?.state,
    });
  };
}

export function useLocation() {
  const location = useTanstackLocation() as any;
  return {
    pathname: location.pathname as string,
    search: (location.searchStr ?? "") as string,
    hash: location.hash ? `#${location.hash}` : "",
    state: location.state as unknown,
    key: (location.key ?? "") as string,
  };
}

type LinkLikeProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  replace?: boolean;
  children?: ReactNode;
};

export const Link = forwardRef<HTMLAnchorElement, LinkLikeProps>(function Link(
  { to, replace, ...rest },
  ref,
) {
  return <AnyLink ref={ref} to={to} replace={replace} {...rest} />;
});

export interface NavLinkProps extends Omit<LinkLikeProps, "className" | "children"> {
  className?: string | ((props: { isActive: boolean }) => string);
  children?: ReactNode | ((props: { isActive: boolean }) => ReactNode);
  end?: boolean;
}

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink(
  { to, className, children, end, ...rest },
  ref,
) {
  const { pathname } = useLocation();
  const isActive = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);

  return (
    <AnyLink
      ref={ref}
      to={to}
      className={typeof className === "function" ? className({ isActive }) : className}
      {...rest}
    >
      {typeof children === "function" ? children({ isActive }) : children}
    </AnyLink>
  );
});

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace });
  }, [to, replace]);
  return null;
}
