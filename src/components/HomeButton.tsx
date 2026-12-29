import CRTIconButton from "./CRTIconButton";

interface HomeButtonProps {
  onClick?: () => void;
  className?: string;
}

/** The one way back to the room, in the corner of every page. */
export default function HomeButton({ onClick, className = "" }: HomeButtonProps) {
  return (
    <CRTIconButton
      onClick={onClick}
      variant="accent"
      className={"px-4 " + className}
      label="Home — Return to TV room"
      text="Home"
    >
      <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
        <path d="M12 2.7 2.5 10.5l1.3 1.6 1.2-1v9.4h5.5v-5.7h3v5.7H19v-9.4l1.2 1 1.3-1.6L12 2.7Z" />
      </svg>
    </CRTIconButton>
  );
}
