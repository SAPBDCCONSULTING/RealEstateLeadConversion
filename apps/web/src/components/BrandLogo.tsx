export default function BrandLogo({
  className = '',
  light = false,
}: {
  className?: string;
  light?: boolean;
}) {
  return (
    <div className={`flex items-center ${className}`}>
      <img
        src="/fpa-ai-logo.png"
        alt="FPA AI"
        width={140}
        height={44}
        className={`h-9 w-auto md:h-10 object-contain ${light ? 'brightness-0 invert' : ''}`}
      />
    </div>
  );
}
