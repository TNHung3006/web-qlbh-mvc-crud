using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using ShopGiaiKhat.Api.Common;

namespace ShopGiaiKhat.Api.Helpers;

public sealed class SafeFileStorage
{
    public const long MaxFileSizeBytes = 5 * 1024 * 1024; // 5 MB

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg",
        ".jpeg",
        ".png",
        ".webp"
    };

    private static readonly byte[] JpegSignature = [0xFF, 0xD8, 0xFF];
    private static readonly byte[] PngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    private static readonly byte[] RiffSignature = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
    private static readonly byte[] WebpSignature = [0x57, 0x45, 0x42, 0x50]; // "WEBP"

    private readonly IWebHostEnvironment _environment;

    public SafeFileStorage(IWebHostEnvironment environment)
    {
        _environment = environment;
    }

    public string GetUploadsDirectory()
    {
        var webRoot = string.IsNullOrWhiteSpace(_environment.WebRootPath)
            ? Path.Combine(_environment.ContentRootPath, "wwwroot")
            : _environment.WebRootPath;

        return Path.Combine(webRoot, "uploads", "products");
    }

    public async Task<string> SaveProductImageAsync(IFormFile? file, CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
        {
            throw new BusinessRuleException("Vui lòng chọn tệp ảnh hợp lệ.");
        }

        if (file.Length > MaxFileSizeBytes)
        {
            throw new BusinessRuleException("Dung lượng ảnh không được vượt quá 5MB.");
        }

        var extension = Path.GetExtension(file.FileName)?.ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(extension) || !AllowedExtensions.Contains(extension))
        {
            throw new BusinessRuleException("Chỉ chấp nhận tệp ảnh có định dạng .jpg, .jpeg, .png hoặc .webp.");
        }

        await using var inputStream = file.OpenReadStream();
        var header = new byte[12];
        var bytesRead = await ReadHeaderBytesAsync(inputStream, header, cancellationToken);

        if (!IsValidMagicBytes(extension, header.AsSpan(0, bytesRead)))
        {
            throw new BusinessRuleException("Nội dung tệp ảnh không khớp với định dạng được khai báo.");
        }

        var uploadsDir = GetUploadsDirectory();
        Directory.CreateDirectory(uploadsDir);

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var fullPath = ResolveSafePath(uploadsDir, fileName)
            ?? throw new BusinessRuleException("Đường dẫn lưu trữ tệp không hợp lệ.");

        try
        {
            await using var outputStream = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
            await outputStream.WriteAsync(header.AsMemory(0, bytesRead), cancellationToken);
            await inputStream.CopyToAsync(outputStream, cancellationToken);
        }
        catch
        {
            if (File.Exists(fullPath))
            {
                TryDeleteFile(fullPath);
            }
            throw;
        }

        return $"/uploads/products/{fileName}";
    }

    public void DeleteProductImage(string? oldImageUrl)
    {
        if (string.IsNullOrWhiteSpace(oldImageUrl))
        {
            return;
        }

        // Normalize backslashes before Path.GetFileName so traversal attempts are stripped on every OS.
        var fileName = Path.GetFileName(oldImageUrl.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(fileName) || fileName is "." or "..")
        {
            return;
        }

        var uploadsDir = GetUploadsDirectory();
        var candidate = ResolveSafePath(uploadsDir, fileName);
        if (candidate is null || !File.Exists(candidate))
        {
            return;
        }

        TryDeleteFile(candidate);
    }

    private static string? ResolveSafePath(string uploadsDir, string fileName)
    {
        var fullUploadsDir = Path.GetFullPath(uploadsDir);
        var prefix = fullUploadsDir.EndsWith(Path.DirectorySeparatorChar)
            ? fullUploadsDir
            : fullUploadsDir + Path.DirectorySeparatorChar;

        var candidate = Path.GetFullPath(Path.Combine(fullUploadsDir, fileName));
        var comparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        return candidate.StartsWith(prefix, comparison) ? candidate : null;
    }

    private static async Task<int> ReadHeaderBytesAsync(Stream stream, byte[] buffer, CancellationToken cancellationToken)
    {
        var totalRead = 0;
        while (totalRead < buffer.Length)
        {
            var read = await stream.ReadAsync(buffer.AsMemory(totalRead, buffer.Length - totalRead), cancellationToken);
            if (read == 0)
            {
                break;
            }
            totalRead += read;
        }
        return totalRead;
    }

    private static bool IsValidMagicBytes(string extension, ReadOnlySpan<byte> header)
    {
        return extension switch
        {
            ".jpg" or ".jpeg" => header.Length >= JpegSignature.Length &&
                                 header[..JpegSignature.Length].SequenceEqual(JpegSignature),
            ".png" => header.Length >= PngSignature.Length &&
                      header[..PngSignature.Length].SequenceEqual(PngSignature),
            ".webp" => header.Length >= 12 &&
                       header[..4].SequenceEqual(RiffSignature) &&
                       header[8..12].SequenceEqual(WebpSignature),
            _ => false
        };
    }

    private static void TryDeleteFile(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (IOException)
        {
            // Ignore transient IO issues when removing obsolete images.
        }
        catch (UnauthorizedAccessException)
        {
            // Ignore permission issues when removing obsolete images.
        }
    }
}
