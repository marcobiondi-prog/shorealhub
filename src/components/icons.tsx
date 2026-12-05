import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(d: string, opts: { fill?: boolean } = {}) {
  // In rem: le icone crescono insieme al testo sugli schermi 2K e 4K.
  return function Icon({ size = 20, style, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        style={{ width: `${size / 16}rem`, height: `${size / 16}rem`, ...style }}
        viewBox="0 0 24 24"
        fill={opts.fill ? "currentColor" : "none"}
        stroke={opts.fill ? "none" : "currentColor"}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
      >
        <path d={d} />
      </svg>
    );
  };
}

export const IconGrid = make("M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z");
export const IconSparkle = make(
  "M12 2v4 M12 18v4 M4.9 4.9l2.8 2.8 M16.3 16.3l2.8 2.8 M2 12h4 M18 12h4 M4.9 19.1l2.8-2.8 M16.3 7.7l2.8-2.8",
);
export const IconScissors = make(
  "M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M8.1 8.1L20 20 M8.1 15.9L20 4",
);
export const IconUpload = make("M12 15V3 M7 8l5-5 5 5 M4 15v5h16v-5");
export const IconTrophy = make(
  "M8 21h8 M12 17v4 M7 4h10v5a5 5 0 0 1-10 0z M7 6H4v1a3 3 0 0 0 3 3 M17 6h3v1a3 3 0 0 1-3 3",
);
export const IconChat = make("M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z");
export const IconMonitor = make("M3 4h18v12H3z M8 20h8 M12 16v4");
export const IconCard = make("M3 5h18v14H3z M3 10h18");
export const IconPanel = make("M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 4v16");
export const IconSearch = make("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-3.5-3.5");
export const IconCheck = make("M5 12l5 5 9-10");
export const IconPlay = make("M6 4l14 8-14 8z", { fill: true });
export const IconPause = make("M6 5h4v14H6z M14 5h4v14h-4z", { fill: true });
export const IconMic = make("M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3");
export const IconMicOff = make(
  "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-.4 1.5 M9 9v2a3 3 0 0 0 4.6 2.5 M5 11a7 7 0 0 0 11.5 5.4 M19 11a7 7 0 0 1-.6 2.8 M12 18v3 M3 3l18 18",
);
export const IconSend = make("M4 12l16-8-6 16-2.5-6.5z M13.5 9.5l-2 2");
export const IconPlus = make("M12 5v14 M5 12h14");
export const IconMinus = make("M5 12h14");
export const IconImage = make("M4 5h16v14H4z M4 16l5-5 4 4 2-2 5 5 M15.5 8.5a1 1 0 1 0 0 .01");
export const IconFile = make("M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6");
export const IconSmile = make("M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8.5 14a4.5 4.5 0 0 0 7 0 M9 9.5h.01 M15 9.5h.01");
export const IconThumb = make("M7 10v11H3V10z M7 10l4-8a3 3 0 0 1 3 3v4h6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.6 21H7");
export const IconArrowLeft = make("M15 18l-6-6 6-6");
export const IconArrowRight = make("M9 18l6-6-6-6");
export const IconHistory = make("M3 12a9 9 0 1 0 3-6.7 M3 4v5h5 M12 7v5l3 2");
export const IconTrash = make("M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13");
export const IconVolume = make("M4 9h4l5-4v14l-5-4H4z M17 9a4 4 0 0 1 0 6");
export const IconVolumeOff = make("M4 9h4l5-4v14l-5-4H4z M16.5 9.5l5 5 M21.5 9.5l-5 5");
export const IconHangup = make("M3 14.5c5-4.7 13-4.7 18 0l-2.2 2.6-3.3-1.4v-2.4a10 10 0 0 0-5 0v2.4l-3.3 1.4z");
export const IconExpand = make("M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5");
export const IconCursor = make("M4 3l16 8-7 2-3 7z");
export const IconNote = make("M4 4h16v10l-6 6H4z M14 20v-6h6");
export const IconText = make("M5 5h14 M12 5v14");
export const IconPen = make("M3 21l4-1L19 8l-3-3L4 17z");
export const IconFilm = make("M3 5h18v14H3z M10 9l5 3-5 3z");
export const IconLink = make(
  "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
);
export const IconUser = make("M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21a8 8 0 0 1 16 0");
export const IconMusic = make("M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z");
export const IconShare = make("M4 12v8h16v-8 M12 3v13 M7 8l5-5 5 5");
export const IconMenu = make("M4 6h16 M4 12h16 M4 18h16");
export const IconClose = make("M6 6l12 12 M18 6L6 18");
export const IconBars = make("M6 5v14 M12 5v14 M18 5v14");
export const IconDownload = make("M12 3v12 M7 10l5 5 5-5 M4 17v3h16v-3");
export const IconLogout = make("M10 4H5v16h5 M14 8l4 4-4 4 M18 12H9");
export const IconPalette = make(
  "M12 3a9 9 0 1 0 0 18c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z M7.5 11.5h.01 M10 7.5h.01 M14.5 7.5h.01 M17 11h.01",
);
export const IconTransition = make("M3 5h7v14H3z M14 5h7v14h-7z M9 12h6 M13 10l2 2-2 2");
export const IconCopy = make("M8 8h12v12H8z M16 8V4H4v12h4");
export const IconFilters = make(
  "M9 8.5a5 5 0 1 0 0 10a5 5 0 1 0 0-10z M15 8.5a5 5 0 1 0 0 10a5 5 0 1 0 0-10z M12 3.5a5 5 0 1 0 0 10a5 5 0 1 0 0-10z",
);
export const IconMagic = make("M4 20L14 10 M14 10l2-2 M17 3v3 M15.5 4.5h3 M20 8v2 M19 9h2 M10 4v2 M9 5h2");
export const IconShapes = make("M8 3.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z M13.5 13.5h7v7h-7z M17 3l4 7h-8z");
